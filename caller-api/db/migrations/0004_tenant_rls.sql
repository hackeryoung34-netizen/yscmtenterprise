-- YSCMT CALLER tenant isolation (development first).
-- Runtime context is transaction-local and must be populated only after JWT verification.
-- This is defense in depth against unscoped application queries; never expose DB credentials to clients.

ALTER TABLE public.caller_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_audit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_auth_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_auth_identities FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_calls FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_idempotency_keys FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_ledger_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_ledger_entries FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_ledger_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_ledger_journals FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_payment_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_payment_transactions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_route_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_route_config FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_voice_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_voice_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caller_wallet_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caller_wallet_accounts FORCE ROW LEVEL SECURITY;

CREATE POLICY caller_accounts_select_own ON public.caller_accounts
  FOR SELECT TO caller_runtime
  USING (id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid);

CREATE POLICY caller_accounts_insert_pending ON public.caller_accounts
  FOR INSERT TO caller_runtime
  WITH CHECK (
    status = 'pending' AND kyc_status = 'not_started' AND role = 'user'
    AND NULLIF(current_setting('app.caller_issuer', true), '') IS NOT NULL
    AND NULLIF(current_setting('app.caller_subject', true), '') IS NOT NULL
  );

CREATE POLICY caller_auth_identity_select_self ON public.caller_auth_identities
  FOR SELECT TO caller_runtime
  USING (
    issuer = NULLIF(current_setting('app.caller_issuer', true), '')
    AND subject = NULLIF(current_setting('app.caller_subject', true), '')
  );

CREATE POLICY caller_auth_identity_insert_self ON public.caller_auth_identities
  FOR INSERT TO caller_runtime
  WITH CHECK (
    account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid
    AND issuer = NULLIF(current_setting('app.caller_issuer', true), '')
    AND subject = NULLIF(current_setting('app.caller_subject', true), '')
  );

CREATE POLICY caller_ledger_accounts_select_wallet ON public.caller_ledger_accounts
  FOR SELECT TO caller_runtime
  USING (
    account_code = 'WALLET:' || NULLIF(current_setting('app.caller_account_id', true), '')
    OR id IN (
      SELECT w.liability_ledger_account_id
      FROM public.caller_wallet_accounts w
      WHERE w.owner_account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid
    )
  );

CREATE POLICY caller_ledger_accounts_insert_wallet_liability ON public.caller_ledger_accounts
  FOR INSERT TO caller_runtime
  WITH CHECK (
    account_code = 'WALLET:' || NULLIF(current_setting('app.caller_account_id', true), '')
    AND account_class = 'liability' AND currency = 'NGN'
  );

CREATE POLICY caller_wallet_select_own ON public.caller_wallet_accounts
  FOR SELECT TO caller_runtime
  USING (owner_account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid);

CREATE POLICY caller_wallet_insert_own ON public.caller_wallet_accounts
  FOR INSERT TO caller_runtime
  WITH CHECK (owner_account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid);

CREATE POLICY caller_calls_select_own ON public.caller_calls
  FOR SELECT TO caller_runtime
  USING (account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid);

CREATE POLICY caller_payment_transactions_select_own ON public.caller_payment_transactions
  FOR SELECT TO caller_runtime
  USING (account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid);

CREATE POLICY caller_ledger_entries_select_own_wallet ON public.caller_ledger_entries
  FOR SELECT TO caller_runtime
  USING (wallet_id IN (
    SELECT w.id FROM public.caller_wallet_accounts w
    WHERE w.owner_account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid
  ));

CREATE POLICY caller_ledger_journals_select_own_wallet ON public.caller_ledger_journals
  FOR SELECT TO caller_runtime
  USING (id IN (
    SELECT e.journal_id
    FROM public.caller_ledger_entries e
    JOIN public.caller_wallet_accounts w ON w.id = e.wallet_id
    WHERE w.owner_account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid
  ));

CREATE POLICY caller_voice_events_select_own_call ON public.caller_voice_events
  FOR SELECT TO caller_runtime
  USING (call_id IN (
    SELECT c.id FROM public.caller_calls c
    WHERE c.account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid
  ));

CREATE POLICY caller_route_config_read_routes ON public.caller_route_config
  FOR SELECT TO caller_runtime USING (true);

-- No policies for audit, payment webhook events, or idempotency keys:
-- caller_runtime remains unable to read those operational/security records.
