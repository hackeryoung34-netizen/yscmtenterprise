-- YSCMT CALLER v1 schema
-- Target: dedicated YSCMT-CALLER-Development / callerdb only.
-- No credentials, provider secrets, or production data are included.
-- Application posting code must use transactions and verify all trust boundaries.

CREATE TABLE caller_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','active','restricted','suspended','closed')),
  kyc_status text NOT NULL DEFAULT 'not_started'
    CHECK (kyc_status IN ('not_started','pending','verified','rejected','expired')),
  role text NOT NULL DEFAULT 'user'
    CHECK (role IN ('user','support','admin','super_admin')),
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE caller_auth_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES caller_accounts(id) ON DELETE RESTRICT,
  issuer text NOT NULL CHECK (length(issuer) BETWEEN 8 AND 512),
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 255),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (issuer, subject),
  UNIQUE (account_id, issuer, subject)
);

CREATE TABLE caller_ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code text NOT NULL UNIQUE CHECK (length(account_code) BETWEEN 2 AND 64),
  account_name text NOT NULL CHECK (length(account_name) BETWEEN 2 AND 120),
  account_class text NOT NULL CHECK (account_class IN ('asset','liability','equity','revenue','expense')),
  currency char(3) NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE caller_wallet_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_account_id uuid NOT NULL REFERENCES caller_accounts(id) ON DELETE RESTRICT,
  currency char(3) NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
  liability_ledger_account_id uuid NOT NULL UNIQUE REFERENCES caller_ledger_accounts(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','restricted','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_account_id, currency),
  UNIQUE (id, owner_account_id)
);

CREATE TABLE caller_ledger_journals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type text NOT NULL CHECK (source_type IN ('topup','call_reservation','call_settlement','refund','reversal','fee','adjustment')),
  source_id text NOT NULL CHECK (length(source_id) BETWEEN 8 AND 160),
  currency char(3) NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted','void')),
  reversal_of_journal_id uuid REFERENCES caller_ledger_journals(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  posted_at timestamptz,
  UNIQUE (source_type, source_id),
  CHECK ((status = 'posted' AND posted_at IS NOT NULL) OR status <> 'posted')
);

CREATE TABLE caller_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id uuid NOT NULL REFERENCES caller_ledger_journals(id) ON DELETE RESTRICT,
  ledger_account_id uuid NOT NULL REFERENCES caller_ledger_accounts(id) ON DELETE RESTRICT,
  wallet_id uuid REFERENCES caller_wallet_accounts(id) ON DELETE RESTRICT,
  direction text NOT NULL CHECK (direction IN ('debit','credit')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX caller_ledger_entries_account_idx ON caller_ledger_entries (ledger_account_id, created_at, id);
CREATE INDEX caller_ledger_entries_wallet_idx ON caller_ledger_entries (wallet_id, created_at, id);
CREATE INDEX caller_ledger_entries_journal_idx ON caller_ledger_entries (journal_id, id);

CREATE TABLE caller_idempotency_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (length(scope) BETWEEN 2 AND 80),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 128),
  request_fingerprint text NOT NULL CHECK (length(request_fingerprint) BETWEEN 16 AND 256),
  result_type text,
  result_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scope, idempotency_key)
);

CREATE TABLE caller_payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES caller_accounts(id) ON DELETE RESTRICT,
  wallet_id uuid NOT NULL,
  provider text NOT NULL CHECK (length(provider) BETWEEN 2 AND 40),
  payment_reference text NOT NULL CHECK (length(payment_reference) BETWEEN 8 AND 128),
  merchant_account_id text NOT NULL CHECK (length(merchant_account_id) BETWEEN 2 AND 160),
  expected_amount_minor bigint NOT NULL CHECK (expected_amount_minor > 0),
  currency char(3) NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','authorized','settled','failed','refunded','reversed','disputed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (wallet_id, account_id) REFERENCES caller_wallet_accounts(id, owner_account_id) ON DELETE RESTRICT,
  UNIQUE (provider, merchant_account_id, payment_reference)
);

CREATE TABLE caller_payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_transaction_id uuid NOT NULL REFERENCES caller_payment_transactions(id) ON DELETE RESTRICT,
  provider text NOT NULL CHECK (length(provider) BETWEEN 2 AND 40),
  provider_event_id text NOT NULL CHECK (length(provider_event_id) BETWEEN 8 AND 160),
  event_type text NOT NULL CHECK (length(event_type) BETWEEN 2 AND 80),
  payload_sha256 char(64) NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  signature_verified boolean NOT NULL DEFAULT false,
  provider_lookup_verified boolean NOT NULL DEFAULT false,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  processing_status text NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','verified','processed','rejected','duplicate','error')),
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE caller_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES caller_accounts(id) ON DELETE RESTRICT,
  wallet_id uuid NOT NULL,
  provider text NOT NULL DEFAULT 'twilio' CHECK (provider IN ('twilio')),
  provider_call_id text UNIQUE,
  destination_ciphertext bytea NOT NULL,
  destination_masked text NOT NULL CHECK (length(destination_masked) BETWEEN 4 AND 32),
  destination_country char(2) NOT NULL CHECK (destination_country IN ('NG','MA')),
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','queued','ringing','in_progress','completed','failed','cancelled','no_answer','busy')),
  quoted_amount_minor bigint NOT NULL CHECK (quoted_amount_minor > 0),
  reserved_amount_minor bigint NOT NULL CHECK (reserved_amount_minor >= 0),
  charged_amount_minor bigint CHECK (charged_amount_minor >= 0),
  currency char(3) NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
  duration_seconds integer CHECK (duration_seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  ended_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (wallet_id, account_id) REFERENCES caller_wallet_accounts(id, owner_account_id) ON DELETE RESTRICT
);

CREATE INDEX caller_calls_account_created_idx ON caller_calls (account_id, created_at DESC);
CREATE INDEX caller_calls_status_created_idx ON caller_calls (status, created_at);

CREATE TABLE caller_voice_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id uuid NOT NULL REFERENCES caller_calls(id) ON DELETE RESTRICT,
  provider text NOT NULL CHECK (provider = 'twilio'),
  provider_event_id text NOT NULL CHECK (length(provider_event_id) BETWEEN 8 AND 160),
  event_type text NOT NULL CHECK (length(event_type) BETWEEN 2 AND 80),
  payload_sha256 char(64) NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  signature_verified boolean NOT NULL DEFAULT false,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  processing_status text NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','verified','processed','rejected','duplicate','error')),
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE caller_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_account_id uuid REFERENCES caller_accounts(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (length(action) BETWEEN 2 AND 100),
  resource_type text NOT NULL CHECK (length(resource_type) BETWEEN 2 AND 80),
  resource_id text NOT NULL CHECK (length(resource_id) BETWEEN 1 AND 160),
  outcome text NOT NULL CHECK (outcome IN ('success','denied','failed')),
  correlation_id text NOT NULL CHECK (length(correlation_id) BETWEEN 8 AND 160),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX caller_audit_resource_idx ON caller_audit_events (resource_type, resource_id, created_at);
CREATE INDEX caller_audit_correlation_idx ON caller_audit_events (correlation_id);

CREATE TABLE caller_route_config (
  country_code char(2) PRIMARY KEY CHECK (country_code IN ('NG','MA')),
  enabled boolean NOT NULL DEFAULT false,
  provider text NOT NULL DEFAULT 'twilio' CHECK (provider = 'twilio'),
  currency char(3) NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
  rate_per_minute_minor bigint CHECK (rate_per_minute_minor > 0),
  minimum_charge_minor bigint CHECK (minimum_charge_minor >= 0),
  billing_increment_seconds integer NOT NULL DEFAULT 60 CHECK (billing_increment_seconds BETWEEN 1 AND 3600),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (enabled = false OR rate_per_minute_minor IS NOT NULL)
);

INSERT INTO caller_route_config (country_code, enabled) VALUES ('NG', false), ('MA', false);
