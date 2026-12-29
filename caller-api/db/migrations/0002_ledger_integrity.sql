-- YSCMT CALLER v2: database-enforced ledger integrity.
-- Additive migration for the isolated CALLER development database only.
-- No existing records are deleted or rewritten.

CREATE OR REPLACE FUNCTION caller_reject_posted_journal_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'posted' THEN
    RAISE EXCEPTION 'Posted ledger journals are immutable';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER caller_journal_immutable
BEFORE UPDATE OR DELETE ON caller_ledger_journals
FOR EACH ROW EXECUTE FUNCTION caller_reject_posted_journal_mutation();

CREATE OR REPLACE FUNCTION caller_reject_posted_entry_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_journal_id uuid;
  journal_status text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    SELECT status INTO journal_status
      FROM caller_ledger_journals
     WHERE id = OLD.journal_id
     FOR KEY SHARE;
    IF journal_status = 'posted' THEN
      RAISE EXCEPTION 'Entries in posted ledger journals are immutable';
    END IF;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    SELECT status INTO journal_status
      FROM caller_ledger_journals
     WHERE id = NEW.journal_id
     FOR KEY SHARE;
    IF journal_status = 'posted' THEN
      RAISE EXCEPTION 'Entries in posted ledger journals are immutable';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER caller_entry_immutable_after_post
BEFORE INSERT OR UPDATE OR DELETE ON caller_ledger_entries
FOR EACH ROW EXECUTE FUNCTION caller_reject_posted_entry_mutation();

CREATE OR REPLACE FUNCTION caller_assert_posted_journal_balanced()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_journal_id uuid;
  journal_status text;
  entry_count bigint;
  debit_total numeric;
  credit_total numeric;
BEGIN
  IF TG_TABLE_NAME = 'caller_ledger_journals' THEN
    target_journal_id := NEW.id;
  ELSE
    target_journal_id := COALESCE(NEW.journal_id, OLD.journal_id);
  END IF;

  SELECT status INTO journal_status
    FROM caller_ledger_journals
   WHERE id = target_journal_id;

  IF journal_status = 'posted' THEN
    SELECT COUNT(*),
           COALESCE(SUM(amount_minor) FILTER (WHERE direction = 'debit'), 0),
           COALESCE(SUM(amount_minor) FILTER (WHERE direction = 'credit'), 0)
      INTO entry_count, debit_total, credit_total
      FROM caller_ledger_entries
     WHERE journal_id = target_journal_id;

    IF entry_count < 2 OR debit_total <= 0 OR debit_total <> credit_total THEN
      RAISE EXCEPTION 'A posted ledger journal must contain at least two entries and equal positive debit and credit totals';
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER caller_journal_balance_check
AFTER INSERT OR UPDATE ON caller_ledger_journals
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION caller_assert_posted_journal_balanced();

CREATE CONSTRAINT TRIGGER caller_entry_balance_check
AFTER INSERT OR UPDATE OR DELETE ON caller_ledger_entries
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION caller_assert_posted_journal_balanced();

COMMENT ON FUNCTION caller_assert_posted_journal_balanced() IS
'Deferred integrity guard: posted CALLER journals must have at least two entries and balanced positive debit/credit totals.';
