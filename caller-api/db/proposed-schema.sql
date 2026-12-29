-- YSCMT CALLER dedicated PostgreSQL schema proposal.
-- DESIGN ONLY: this file has NOT been executed against any database.
-- Never run against the Student Portal or Revenue databases.
BEGIN;

CREATE TABLE caller_accounts (
  id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9][A-Za-z0-9:_-]{2,127}$'),
  status text NOT NULL CHECK (status IN ('active', 'restricted', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE caller_wallet_accounts (
  id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9][A-Za-z0-9:_-]{2,127}$'),
  owner_account_id text NOT NULL REFERENCES caller_accounts(id) ON DELETE RESTRICT,
  currency char(3) NOT NULL CHECK (currency = 'NGN'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_account_id, currency)
);

CREATE TABLE caller_payment_events (
  id bigserial PRIMARY KEY,
  provider text NOT NULL CHECK (length(provider) BETWEEN 2 AND 40),
  provider_event_id text NOT NULL CHECK (length(provider_event_id) BETWEEN 8 AND 160),
  payment_reference text NOT NULL CHECK (length(payment_reference) BETWEEN 8 AND 128),
  merchant_account_id text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency = 'NGN'),
  settlement_status text NOT NULL CHECK (settlement_status IN ('verified_settled', 'reversed', 'refunded')),
  verified_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_event_id),
  UNIQUE (provider, payment_reference)
);

CREATE TABLE caller_idempotency_keys (
  id bigserial PRIMARY KEY,
  scope text NOT NULL CHECK (length(scope) BETWEEN 2 AND 80),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 128),
  request_fingerprint text NOT NULL CHECK (length(request_fingerprint) BETWEEN 16 AND 256),
  result_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scope, idempotency_key)
);

CREATE TABLE caller_ledger_journals (
  id text PRIMARY KEY CHECK (length(id) BETWEEN 8 AND 160),
  source_type text NOT NULL CHECK (source_type IN ('topup', 'call_reservation', 'call_settlement', 'refund', 'reversal', 'adjustment', 'fee')),
  source_reference text NOT NULL CHECK (length(source_reference) BETWEEN 8 AND 160),
  currency char(3) NOT NULL CHECK (currency = 'NGN'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'void')),
  created_at timestamptz NOT NULL DEFAULT now(),
  posted_at timestamptz,
  UNIQUE (source_type, source_reference),
  CHECK ((status = 'posted' AND posted_at IS NOT NULL) OR status <> 'posted')
);

CREATE TABLE caller_ledger_entries (
  id bigserial PRIMARY KEY,
  journal_id text NOT NULL REFERENCES caller_ledger_journals(id) ON DELETE RESTRICT,
  wallet_account_id text NOT NULL REFERENCES caller_wallet_accounts(id) ON DELETE RESTRICT,
  direction text NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency = 'NGN'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX caller_ledger_entries_wallet_created_idx
  ON caller_ledger_entries (wallet_account_id, created_at, id);
CREATE INDEX caller_payment_events_received_idx
  ON caller_payment_events (received_at, id);

CREATE TABLE caller_audit_events (
  id bigserial PRIMARY KEY,
  actor_account_id text REFERENCES caller_accounts(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (length(action) BETWEEN 2 AND 100),
  resource_type text NOT NULL CHECK (length(resource_type) BETWEEN 2 AND 80),
  resource_id text NOT NULL CHECK (length(resource_id) BETWEEN 1 AND 160),
  outcome text NOT NULL CHECK (outcome IN ('success', 'denied', 'failed')),
  correlation_id text NOT NULL CHECK (length(correlation_id) BETWEEN 8 AND 160),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX caller_audit_resource_idx
  ON caller_audit_events (resource_type, resource_id, created_at);
CREATE INDEX caller_audit_correlation_idx
  ON caller_audit_events (correlation_id);

-- A posted journal must balance at transaction commit. The constraint trigger
-- is deferred so the application can insert a draft journal and all its lines,
-- then mark it posted in one transaction.
CREATE FUNCTION caller_assert_posted_journal_balanced()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  target_journal_id text;
  second_journal_id text;
  journal_to_check text;
  target_status text;
  debit_total numeric;
  credit_total numeric;
  line_count bigint;
BEGIN
  IF TG_TABLE_NAME = 'caller_ledger_journals' THEN
    IF TG_OP = 'DELETE' THEN
      target_journal_id := OLD.id;
    ELSE
      target_journal_id := NEW.id;
    END IF;
  ELSE
    IF TG_OP = 'DELETE' THEN
      target_journal_id := OLD.journal_id;
    ELSIF TG_OP = 'UPDATE' THEN
      target_journal_id := OLD.journal_id;
      second_journal_id := NEW.journal_id;
    ELSE
      target_journal_id := NEW.journal_id;
    END IF;
  END IF;

  FOREACH journal_to_check IN ARRAY ARRAY[target_journal_id, second_journal_id]
  LOOP
    IF journal_to_check IS NULL THEN
      CONTINUE;
    END IF;
    SELECT status INTO target_status
    FROM caller_ledger_journals
    WHERE id = journal_to_check;

    IF target_status = 'posted' THEN
      SELECT
        COALESCE(SUM(amount_minor) FILTER (WHERE direction = 'debit'), 0),
        COALESCE(SUM(amount_minor) FILTER (WHERE direction = 'credit'), 0),
        COUNT(*)
      INTO debit_total, credit_total, line_count
      FROM caller_ledger_entries
      WHERE journal_id = journal_to_check;

      IF line_count < 2 OR debit_total <> credit_total THEN
        RAISE EXCEPTION 'Posted ledger journal % is not balanced', journal_to_check
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER caller_journal_balance_on_status
AFTER INSERT OR UPDATE ON caller_ledger_journals
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION caller_assert_posted_journal_balanced();

CREATE CONSTRAINT TRIGGER caller_journal_balance_on_entry
AFTER INSERT OR UPDATE OR DELETE ON caller_ledger_entries
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION caller_assert_posted_journal_balanced();

-- Posted journal headers and entries are append-only. A future correction
-- must be represented by a new compensating journal, not UPDATE/DELETE.
CREATE FUNCTION caller_prevent_posted_ledger_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  target_id text;
  target_status text;
BEGIN
  IF TG_TABLE_NAME = 'caller_ledger_journals' THEN
    target_id := OLD.id;
    SELECT status INTO target_status
    FROM caller_ledger_journals
    WHERE id = target_id;
    IF target_status = 'posted' THEN
      RAISE EXCEPTION 'Posted ledger data is immutable; use a compensating journal'
        USING ERRCODE = '55000';
    END IF;
  ELSE
    IF TG_OP = 'INSERT' THEN
      target_id := NEW.journal_id;
    ELSE
      target_id := OLD.journal_id;
    END IF;
    SELECT status INTO target_status
    FROM caller_ledger_journals
    WHERE id = target_id;
    IF target_status = 'posted' THEN
      RAISE EXCEPTION 'Posted ledger data is immutable; use a compensating journal'
        USING ERRCODE = '55000';
    END IF;
    IF TG_OP = 'UPDATE' THEN
      SELECT status INTO target_status
      FROM caller_ledger_journals
      WHERE id = NEW.journal_id;
      IF target_status = 'posted' THEN
        RAISE EXCEPTION 'Cannot move ledger entries into a posted journal'
          USING ERRCODE = '55000';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER caller_ledger_header_immutable
BEFORE UPDATE OR DELETE ON caller_ledger_journals
FOR EACH ROW EXECUTE FUNCTION caller_prevent_posted_ledger_mutation();

CREATE TRIGGER caller_ledger_entry_immutable
BEFORE INSERT OR UPDATE OR DELETE ON caller_ledger_entries
FOR EACH ROW EXECUTE FUNCTION caller_prevent_posted_ledger_mutation();

COMMIT;

-- Production follow-up (not included here): role grants, RLS, tenant isolation,
-- encrypted PII storage, backup/restore policy, retention, partitioning,
-- transaction isolation, and migration rollback plan require separate review.
