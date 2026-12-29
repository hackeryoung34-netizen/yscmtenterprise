CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS caller_private;
REVOKE ALL ON SCHEMA caller_private FROM PUBLIC;
REVOKE ALL ON SCHEMA caller_private FROM caller_runtime;
CREATE TABLE IF NOT EXISTS caller_private.context_secret (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  secret_hex text NOT NULL CHECK (secret_hex ~ '^[0-9a-f]{64,}$')
);
REVOKE ALL ON TABLE caller_private.context_secret FROM PUBLIC;
REVOKE ALL ON TABLE caller_private.context_secret FROM caller_runtime;
CREATE OR REPLACE FUNCTION caller_private.verified_identity_context()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, caller_private, public
AS $fn$
  SELECT COALESCE((
    SELECT
      split_part(p.payload, '|', 1) = 'identity'
      AND split_part(p.payload, '|', 2) = NULLIF(current_setting('app.caller_issuer', true), '')
      AND split_part(p.payload, '|', 3) = NULLIF(current_setting('app.caller_subject', true), '')
      AND split_part(p.payload, '|', 4) ~ '^[0-9]{10}$'
      AND split_part(p.payload, '|', 4)::bigint > extract(epoch FROM statement_timestamp())::bigint
      AND split_part(p.payload, '|', 4)::bigint <= extract(epoch FROM statement_timestamp())::bigint + 60
      AND public.hmac(convert_to(p.payload, 'UTF8'), decode(s.secret_hex, 'hex'), 'sha256') = decode(p.signature, 'hex')
    FROM (
      SELECT
        NULLIF(current_setting('app.caller_identity_payload', true), '') AS payload,
        NULLIF(current_setting('app.caller_identity_signature', true), '') AS signature
    ) p
    CROSS JOIN caller_private.context_secret s
    WHERE s.singleton = true
      AND p.payload IS NOT NULL AND p.signature ~ '^[0-9a-f]{64}$'
      AND array_length(string_to_array(p.payload, '|'), 1) = 4
  ), false)
$fn$;
CREATE OR REPLACE FUNCTION caller_private.verified_account_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, caller_private, public
AS $fn$
  SELECT CASE WHEN COALESCE((
    SELECT
      split_part(p.payload, '|', 1) = 'account'
      AND split_part(p.payload, '|', 3) = NULLIF(current_setting('app.caller_issuer', true), '')
      AND split_part(p.payload, '|', 4) = NULLIF(current_setting('app.caller_subject', true), '')
      AND split_part(p.payload, '|', 5) ~ '^[0-9]{10}$'
      AND split_part(p.payload, '|', 5)::bigint > extract(epoch FROM statement_timestamp())::bigint
      AND split_part(p.payload, '|', 5)::bigint <= extract(epoch FROM statement_timestamp())::bigint + 60
      AND public.hmac(convert_to(p.payload, 'UTF8'), decode(s.secret_hex, 'hex'), 'sha256') = decode(p.signature, 'hex')
    FROM (
      SELECT
        NULLIF(current_setting('app.caller_account_payload', true), '') AS payload,
        NULLIF(current_setting('app.caller_account_signature', true), '') AS signature
    ) p
    CROSS JOIN caller_private.context_secret s
    WHERE s.singleton = true
      AND p.payload IS NOT NULL AND p.signature ~ '^[0-9a-f]{64}$'
      AND array_length(string_to_array(p.payload, '|'), 1) = 5
      AND split_part(p.payload, '|', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ), false) THEN
    split_part(current_setting('app.caller_account_payload', true), '|', 2)::uuid
  ELSE NULL END
$fn$;
REVOKE ALL ON FUNCTION caller_private.verified_identity_context() FROM PUBLIC;
REVOKE ALL ON FUNCTION caller_private.verified_account_id() FROM PUBLIC;
GRANT USAGE ON SCHEMA caller_private TO caller_runtime;
GRANT EXECUTE ON FUNCTION caller_private.verified_identity_context() TO caller_runtime;
GRANT EXECUTE ON FUNCTION caller_private.verified_account_id() TO caller_runtime;
DROP POLICY IF EXISTS caller_accounts_select_own ON public.caller_accounts;
CREATE POLICY caller_accounts_select_own ON public.caller_accounts FOR SELECT TO caller_runtime USING (id = caller_private.verified_account_id());
DROP POLICY IF EXISTS caller_accounts_insert_pending ON public.caller_accounts;
CREATE POLICY caller_accounts_insert_pending ON public.caller_accounts FOR INSERT TO caller_runtime WITH CHECK (status = 'pending' AND kyc_status = 'not_started' AND role = 'user' AND caller_private.verified_identity_context());
DROP POLICY IF EXISTS caller_auth_identity_select_self ON public.caller_auth_identities;
CREATE POLICY caller_auth_identity_select_self ON public.caller_auth_identities FOR SELECT TO caller_runtime USING (caller_private.verified_identity_context() AND issuer = NULLIF(current_setting('app.caller_issuer', true), '') AND subject = NULLIF(current_setting('app.caller_subject', true), ''));
DROP POLICY IF EXISTS caller_auth_identity_insert_self ON public.caller_auth_identities;
CREATE POLICY caller_auth_identity_insert_self ON public.caller_auth_identities FOR INSERT TO caller_runtime WITH CHECK (account_id = caller_private.verified_account_id() AND caller_private.verified_identity_context() AND issuer = NULLIF(current_setting('app.caller_issuer', true), '') AND subject = NULLIF(current_setting('app.caller_subject', true), ''));
DROP POLICY IF EXISTS caller_ledger_accounts_select_wallet ON public.caller_ledger_accounts;
CREATE POLICY caller_ledger_accounts_select_wallet ON public.caller_ledger_accounts FOR SELECT TO caller_runtime USING (account_code = 'WALLET:' || caller_private.verified_account_id()::text OR id IN (SELECT w.liability_ledger_account_id FROM public.caller_wallet_accounts w WHERE w.owner_account_id = caller_private.verified_account_id()));
DROP POLICY IF EXISTS caller_ledger_accounts_insert_wallet_liability ON public.caller_ledger_accounts;
CREATE POLICY caller_ledger_accounts_insert_wallet_liability ON public.caller_ledger_accounts FOR INSERT TO caller_runtime WITH CHECK (account_code = 'WALLET:' || caller_private.verified_account_id()::text AND account_class = 'liability' AND currency = 'NGN');
DROP POLICY IF EXISTS caller_wallet_select_own ON public.caller_wallet_accounts;
CREATE POLICY caller_wallet_select_own ON public.caller_wallet_accounts FOR SELECT TO caller_runtime USING (owner_account_id = caller_private.verified_account_id());
DROP POLICY IF EXISTS caller_wallet_insert_own ON public.caller_wallet_accounts;
CREATE POLICY caller_wallet_insert_own ON public.caller_wallet_accounts FOR INSERT TO caller_runtime WITH CHECK (owner_account_id = caller_private.verified_account_id());
DROP POLICY IF EXISTS caller_calls_select_own ON public.caller_calls;
CREATE POLICY caller_calls_select_own ON public.caller_calls FOR SELECT TO caller_runtime USING (account_id = caller_private.verified_account_id());
DROP POLICY IF EXISTS caller_payment_transactions_select_own ON public.caller_payment_transactions;
CREATE POLICY caller_payment_transactions_select_own ON public.caller_payment_transactions FOR SELECT TO caller_runtime USING (account_id = caller_private.verified_account_id());
DROP POLICY IF EXISTS caller_ledger_entries_select_own_wallet ON public.caller_ledger_entries;
CREATE POLICY caller_ledger_entries_select_own_wallet ON public.caller_ledger_entries FOR SELECT TO caller_runtime USING (wallet_id IN (SELECT w.id FROM public.caller_wallet_accounts w WHERE w.owner_account_id = caller_private.verified_account_id()));
DROP POLICY IF EXISTS caller_ledger_journals_select_own_wallet ON public.caller_ledger_journals;
CREATE POLICY caller_ledger_journals_select_own_wallet ON public.caller_ledger_journals FOR SELECT TO caller_runtime USING (id IN (SELECT e.journal_id FROM public.caller_ledger_entries e JOIN public.caller_wallet_accounts w ON w.id = e.wallet_id WHERE w.owner_account_id = caller_private.verified_account_id()));
DROP POLICY IF EXISTS caller_voice_events_select_own_call ON public.caller_voice_events;
CREATE POLICY caller_voice_events_select_own_call ON public.caller_voice_events FOR SELECT TO caller_runtime USING (call_id IN (SELECT c.id FROM public.caller_calls c WHERE c.account_id = caller_private.verified_account_id()));
