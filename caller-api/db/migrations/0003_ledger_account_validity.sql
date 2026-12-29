-- CALLER ledger currency, account-state and wallet-attribution invariants.
-- Additive and scoped to the isolated CALLER database.

CREATE OR REPLACE FUNCTION caller_assert_posted_journal_accounts_valid()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_journal_id uuid;
  journal_row caller_ledger_journals%ROWTYPE;
  invalid_count bigint;
BEGIN
  IF TG_TABLE_NAME = 'caller_ledger_journals' THEN
    target_journal_id := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN
    target_journal_id := OLD.journal_id;
  ELSE
    target_journal_id := NEW.journal_id;
  END IF;

  SELECT * INTO journal_row FROM caller_ledger_journals WHERE id = target_journal_id;
  IF NOT FOUND OR journal_row.status <> 'posted' THEN RETURN NULL; END IF;

  SELECT COUNT(*) INTO invalid_count
    FROM caller_ledger_entries e
    JOIN caller_ledger_accounts a ON a.id = e.ledger_account_id
    LEFT JOIN caller_wallet_accounts w ON w.id = e.wallet_id
   WHERE e.journal_id = target_journal_id
     AND (
       e.currency <> journal_row.currency
       OR e.currency <> a.currency
       OR a.status <> 'active'
       OR (e.wallet_id IS NOT NULL AND (
         w.id IS NULL
         OR w.currency <> e.currency
         OR w.liability_ledger_account_id <> e.ledger_account_id
       ))
     );

  IF invalid_count > 0 THEN
    RAISE EXCEPTION 'Posted journal contains an inactive, currency-mismatched, or incorrectly attributed ledger entry';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER caller_journal_account_validity_check
AFTER INSERT OR UPDATE ON caller_ledger_journals
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION caller_assert_posted_journal_accounts_valid();

CREATE CONSTRAINT TRIGGER caller_entry_account_validity_check
AFTER INSERT OR UPDATE OR DELETE ON caller_ledger_entries
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION caller_assert_posted_journal_accounts_valid();

CREATE CONSTRAINT TRIGGER caller_ledger_account_validity_check
AFTER UPDATE ON caller_ledger_accounts
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION caller_assert_posted_journal_accounts_valid();
