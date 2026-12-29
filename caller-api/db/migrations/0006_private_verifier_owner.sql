-- Isolate SECURITY DEFINER ownership from the elevated application/schema owner.
-- Apply only to YSCMT-CALLER-Development.
CREATE ROLE caller_context_verifier NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
GRANT caller_context_verifier TO caller_app;
ALTER SCHEMA caller_private OWNER TO caller_context_verifier;
ALTER TABLE caller_private.context_secret OWNER TO caller_context_verifier;
ALTER FUNCTION caller_private.verified_identity_context() OWNER TO caller_context_verifier;
ALTER FUNCTION caller_private.verified_account_id() OWNER TO caller_context_verifier;
GRANT USAGE ON SCHEMA caller_private TO caller_runtime;
GRANT EXECUTE ON FUNCTION caller_private.verified_identity_context() TO caller_runtime;
GRANT EXECUTE ON FUNCTION caller_private.verified_account_id() TO caller_runtime;
REVOKE ALL ON TABLE caller_private.context_secret FROM PUBLIC, caller_runtime, caller_app;
REVOKE caller_context_verifier FROM caller_app;
