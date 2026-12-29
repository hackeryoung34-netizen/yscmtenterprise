-- YSCMT CALLER tenant isolation (development first).
-- Runtime context is transaction-local and must be populated only after JWT verification.
-- This is defense in depth against unscoped application queries; never expose DB credentials to clients.

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'caller_accounts','caller_audit_events','caller_auth_identities','caller_calls',
    'caller_idempotency_keys','caller_ledger_accounts','caller_ledger_entries',
    'caller_ledger_journals','caller_payment_events','caller_payment_transactions',
    'caller_route_config','caller_voice_events','caller_wallet_accounts'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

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
  USING (id IN (
    SELECT w.liability_ledger_account_id
    FROM public.caller_wallet_accounts w
    WHERE w.owner_account_id = NULLIF(current_setting('app.caller_account_id', true), '')::uuid
  ));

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
