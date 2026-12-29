# YSCMT CALLER — development integration status

Updated: 2026-12-29

## Neon development resources

- Neon project: `YSCMT-CALLER-Development`
- Project ID: `dawn-violet-47378619`
- Branch: `development`
- Branch ID: `br-delicate-water-bgnms8qg`
- Database: `callerdb`
- PostgreSQL: 18
- 13 CALLER application tables created by `db/migrations/0001_caller_core_schema.sql`.
- `db/migrations/0002_ledger_integrity.sql` adds database guards for balanced posted journals and immutable posted journals/entries.
- `db/migrations/0003_ledger_account_validity.sql` adds deferred checks for ledger currency, active ledger accounts and wallet-to-ledger attribution.
- Migration was first prepared on a temporary Neon branch, inspected, then applied only to the dedicated CALLER development branch.

## Managed Better Auth

- Provider: Managed Better Auth
- Auth URL: `https://ep-super-hill-bgdk9351.neonauth.c-9.eu-central-1.aws.neon.tech/callerdb/auth`
- JWKS URL: `https://ep-super-hill-bgdk9351.neonauth.c-9.eu-central-1.aws.neon.tech/callerdb/auth/.well-known/jwks.json`
- Application name: YSCMT CALLER
- Trusted origin: `https://www.yscmtenterprise.ng`
- Localhost access: disabled
- Email/password: enabled; verification required using OTP; session revocation on password reset enabled.
- Neon shared sender remains configured; branded YSCMT SMTP is still outstanding.

## Code added on `feature/caller-backend-integration`

- CALLER API database pool and Neon JWT verifier.
- Authenticated account bootstrap that maps issuer + subject to a new internal account and creates an empty NGN wallet; new accounts now start `pending` rather than `active`.
- Read-only wallet balance endpoint.
- Quote endpoint that checks approved route configuration and fails closed when the route is disabled.
- Call endpoint that remains disabled and returns 503.
- Neon `@neon/auth` client dependency and web sign-up/sign-in/OTP verification/sign-out panel.
- Same-site `/caller-auth` Vercel rewrite to the dedicated Neon Auth endpoint.

These are source-code changes on a separate branch only. They have not been deployed or end-to-end tested.

## Verified database defaults

The `caller_route_config` table contains Nigeria (NG) and Morocco (MA). Both routes are disabled and have no tariff configured. All 13 application tables currently have RLS disabled. They must not be exposed through a browser-facing Data API until a tested ownership policy and grants are in place.

## Remaining before production readiness

1. Create and configure a dedicated least-privilege database runtime role and store its connection string only in Vercel environment settings.
2. Configure a branded SMTP sender and verify sign-up OTP, recovery and email deliverability.
3. Test the same-site auth proxy, cookies, OTP flow, session persistence and token refresh on iOS Safari and desktop browsers.
4. Implement/verify native iOS and Android secure token storage.
5. Enforce row ownership, roles and account status on every API operation; add RLS or another proven tenant-isolation boundary.
6. Extend the ledger guards into atomic reservation/settlement/refund procedures and run PostgreSQL concurrency tests. Current migrations enforce balanced posted journals, immutable posted journals/entries, active ledger accounts, currency consistency and wallet attribution; transaction-level checks rejected invalid postings and edits.
7. Implement a dedicated CALLER Paystack adapter with signature verification, provider transaction lookup, idempotency and reconciliation. Do not alter existing YSCMT Paystack settings or webhooks.
8. Implement Twilio outbound call creation, signed callbacks, fraud controls, call reconciliation and encrypted destination storage.
9. Confirm real NG and MA carrier rates, caller-ID rules, taxes, local legal/operator obligations and Twilio Voice Geo Permissions.
10. Run end-to-end and security tests, then request explicit approval before production deployment or enabling paid features.

## Explicitly not done

- No Vercel environment variables added and no deployment triggered.
- No source merged into `main`.
- No Student Portal or Revenue database/resource changed.
- No existing Paystack webhook/key/setting changed.
- No Twilio credential, number or Geo Permission changed.
- No live calls, top-ups, refunds or payouts enabled.


## Additional database privilege audit (2026-12-29)

A read-only catalog audit found that the existing `caller_app` role is not suitable as a production runtime identity:

- It has LOGIN, CREATEDB, CREATEROLE and BYPASSRLS attributes.
- It is a member of `neon_superuser`.
- It owns all 13 CALLER application tables and has broad table privileges, including DELETE, TRUNCATE, TRIGGER and UPDATE.
- It has CREATE on the public schema.

This is a development-branch finding only. No role attributes, memberships, grants, ownership, passwords or database records were changed during this audit. Do not put a connection string for this role into Vercel or any production runtime.

### Required remediation before runtime connection

1. Preserve a controlled owner/migration identity that is never used by the application.
2. Provision a separate CALLER runtime login with no superuser, createdb, createrole, bypass-RLS, schema-create, ownership or Neon administrative membership.
3. Transfer application table ownership to a controlled non-runtime owner, then grant the runtime role only the exact SELECT/INSERT/UPDATE permissions required by each API path; do not grant DELETE, TRUNCATE, TRIGGER, REFERENCES or schema CREATE by default.
4. Use transaction-scoped account context and enforce tenant ownership in every query or a tested database policy. Do not rely on client-supplied account IDs.
5. Store the new runtime secret only in the CALLER-specific Vercel environment scope after the permission model is tested. Never reuse the existing `caller_app` credential.
6. Re-test the bootstrap, wallet and quote endpoints under the restricted role, including negative cross-account tests.

The branch comparison also shows `feature/caller-backend-integration` is 38 commits ahead and 1 commit behind `main` (diverged). Do not merge or deploy until the one-commit divergence is reviewed and reconciled without overwriting unrelated main-branch work.


### Main-branch divergence review

The single commit present on `main` but not on this feature branch changes `api/_lib/social.js` (two lines in the followers/following listing). The newer `main` version includes private-profile visibility checks and suppresses private profile details for viewers who are not allowed to see them. The feature branch still has the older behavior. This is an unrelated Social privacy/security fix and must be preserved during reconciliation. No Social code was changed as part of this CALLER task; do not merge this branch as-is.


### Refined CALLER database access design (read-only review, 2026-12-29)

A second catalog review confirms:

- The only customer-created Postgres role returned by Neon is `caller_app`; the CALLER database `callerdb` is owned by `caller_app`.
- `caller_app` can LOGIN and has `CREATEDB`, `CREATEROLE`, `BYPASSRLS` and `REPLICATION`; it has CREATE on the `public` schema. It must not be used by the deployed API.
- Neon-managed system roles (`cloud_admin`, `neon_service`, `neon_auth`, `neon_superuser`, etc.) are provider-managed and must not be altered by this application task.
- The API's current SQL paths can be served by a much narrower role: SELECT on `caller_accounts`, `caller_auth_identities`, `caller_wallet_accounts`, `caller_ledger_entries`, `caller_ledger_journals`, `caller_calls`, and `caller_route_config`; INSERT only on `caller_accounts`, `caller_auth_identities`, `caller_wallet_accounts`, and `caller_ledger_accounts`. No UPDATE, DELETE, TRUNCATE, schema CREATE, role membership, database ownership, or RLS bypass is required by the current endpoints.
- `caller_ledger_accounts` is only inserted during first-account bootstrap; no runtime endpoint currently needs to update or delete it. The role must not be granted blanket write access to all tables.
- This remains a design recommendation only. No new role, password, grants, ownership changes, RLS policies, or database objects were created or altered during this review. A role and exact grants should be created only after the owner confirms the change and the restricted connection is tested.

### Current API authorization review

The existing endpoints resolve a CALLER identity using the verified JWT issuer + subject mapping. Account bootstrap is transaction-scoped and uses an advisory transaction lock to prevent duplicate first-login account creation. Wallet reads are joined through the authenticated identity mapping, and quote reads are limited to the NG/MA route configuration. The call-creation endpoint remains fail-closed. Keep these endpoints server-only; do not expose the CALLER schema through a browser Data API. Add cross-account negative tests before any payment or call mutation endpoints are enabled.


### CALLER restricted runtime role created and verified (2026-12-29)

Following explicit owner approval, a separate login role `caller_runtime` was created on the isolated Neon project `YSCMT-CALLER-Development`, branch `development` (`br-delicate-water-bgnms8qg`), database `callerdb` only. The existing `caller_app` role and all provider-managed Neon roles were left unchanged.

Verified effective permissions for `caller_runtime`:

- LOGIN enabled; CREATEDB, CREATEROLE, BYPASSRLS and REPLICATION all false.
- No Postgres role memberships; no CREATE on schema `public`; USAGE on `public` only.
- SELECT on exactly: `caller_accounts`, `caller_auth_identities`, `caller_calls`, `caller_ledger_accounts`, `caller_ledger_entries`, `caller_ledger_journals`, `caller_route_config`, `caller_wallet_accounts`.
- INSERT on exactly: `caller_accounts`, `caller_auth_identities`, `caller_ledger_accounts`, `caller_wallet_accounts`.
- SELECT was explicitly revoked from `caller_audit_events`, `caller_idempotency_keys`, `caller_payment_events`, `caller_payment_transactions` and `caller_voice_events`.
- No UPDATE, DELETE or TRUNCATE privilege on any public table. No schema CREATE.
- A real SELECT under the runtime role on an allowed table succeeded; SELECT on `caller_payment_transactions` was denied by PostgreSQL as expected. Catalog privilege checks confirmed the exact grant set.

The SELECT grant on `caller_ledger_accounts` is required for the bootstrap INSERT ... RETURNING id path. This role is still not ready to be configured in Vercel: table ownership remains with the elevated legacy `caller_app` role, RLS/tenant isolation has not yet been completed, and endpoint integration tests under the new role are pending. Do not expose this database through a browser Data API. The generated password was not committed to GitHub or printed in this status document. No Vercel environment variables were changed and no deployment was triggered.


### Tenant-isolation readiness review (2026-12-29)

A read-only schema/API review was completed after provisioning `caller_runtime`:

- All 13 application tables are still owned by `caller_app`; RLS is disabled and there are no policies on any table.
- `caller_runtime` has the verified narrow grants recorded above, but its SELECT access is not yet row-filtered by account. In particular, it can read rows from `caller_calls` and other granted tables if a future query omits its ownership predicate.
- Current account bootstrap maps the verified JWT `issuer + subject` to an internal account and uses a transaction-scoped advisory lock. Wallet reads join through that identity mapping. This is useful application-level filtering, but it is not a database tenant-isolation boundary.
- Do not add the runtime connection string to Vercel or use this role for customer-facing traffic until RLS/tenant isolation is designed, enabled and negatively tested.
- A safe RLS design must account for the multi-table ownership graph: account identity, wallet ownership, call ownership, ledger-entry wallet attribution, and shared ledger journals/accounts. It must establish a trusted per-transaction account context and ensure a caller cannot choose another account ID. Policies must not accidentally block the account-bootstrap transaction or leak cross-account ledger/call rows.
- No RLS policy, ownership transfer, grants change, or data mutation was made in this review. These changes are intentionally held for a separate migration plan and explicit approval.

### Next gated work

1. Design a transaction-scoped tenant context and RLS policies for each account-owned table, including ledger/call joins; include negative tests that attempt to read another account's rows.
2. Decide whether to transfer application table ownership to a dedicated NOLOGIN owner role; preserve the existing elevated owner only for controlled migrations, never runtime.
3. Run the bootstrap, wallet, and quote integration tests using `caller_runtime` after policies are applied.
4. Only after those checks, consider a CALLER-only Vercel environment variable and controlled deployment. No deployment is authorized by this status update.


### RLS rollout and transaction-context test (2026-12-29)

Following explicit approval, migration `0004_tenant_rls.sql` was prepared on a disposable Neon branch, tested, then applied only to `YSCMT-CALLER-Development/development` (`br-delicate-water-bgnms8qg`). All 13 CALLER tables now have both RLS enabled and FORCE ROW LEVEL SECURITY. Policies scope customer account, identity, wallet, call, payment-transaction, ledger-entry/journal, voice-event and wallet-liability-ledger reads; route configuration remains readable by the runtime role. Audit events, payment webhook events and idempotency keys have no runtime policies and remain inaccessible under its existing grants.

The API branch was updated so:
- `api/caller/me.js` sets verified issuer + subject as transaction-local context, resolves the internal account through the identity table, then sets the resolved account ID before account/wallet bootstrap operations.
- `api/caller/wallet.js` now uses an explicit transaction, resolves the account from verified issuer + subject, sets the account context, reads only that account's wallet, then commits. Context is transaction-local and is cleared automatically at transaction end.

Disposable-branch tests under `caller_runtime` confirmed:
- With account A context, only account A, its identity, wallet and wallet liability ledger account were visible.
- An explicit query for account B returned zero rows.
- Without context, customer account and wallet queries returned zero rows.
- Both NG/MA route configuration rows remained readable.
- Runtime SELECT from `caller_audit_events` was denied by PostgreSQL.
- The initial account + wallet bootstrap INSERT/RETURNING flow succeeded after adjusting the ledger-account SELECT policy to permit only the caller's own wallet-liability account.

**Important limitation discovered by an adversarial test:** PostgreSQL custom settings such as `app.caller_account_id` can be set by any session using the runtime login. A test deliberately supplied account A's identity context but forged account B's account-ID setting; RLS then exposed account B's row. Therefore these GUC-based policies are useful defense-in-depth against accidentally unscoped application queries, but they are **not a cryptographically trusted tenant boundary against a compromised runtime credential or arbitrary SQL execution**. Do not describe tenant isolation as production-complete, do not enable customer traffic, and do not add `CALLER_DATABASE_URL` to Vercel yet.

Before production, replace the plain account-ID GUC trust with a tamper-resistant context assertion (for example, a backend-signed, short-lived account assertion verified inside a narrowly scoped database function), then repeat adversarial cross-account tests. This requires a separate CALLER-only signing secret and secure deployment configuration; no such secret has been created or configured. The current migration and tests contain no real customer data. The disposable test branch was deleted after validation.

No ownership transfer was made: all tables remain owned by elevated `caller_app`. No changes were made to Student Portal, Revenue, main branch, Twilio, Paystack, Vercel environment variables or production deployment.


### Signed-context remediation design (2026-12-29)

The adversarial test proved that transaction-local PostgreSQL custom settings are caller-writable, so they cannot be treated as trusted identity by themselves. A first backend building block has now been added on the feature branch:

- `api/_lib/caller-context.js` creates 60-second HMAC-SHA256 assertions for either a verified issuer+subject identity context or an account context.
- It requires a CALLER-only `CALLER_CONTEXT_HMAC_SECRET` environment variable containing at least 32 bytes encoded as hex.
- The signer is deliberately not wired into account or wallet API paths yet. The database-side verifier, protected secret storage, and RLS policy conversion must be implemented and adversarially tested first.
- No signing secret has been generated, stored, exposed, or configured in Vercel. No environment variables were changed.

Next implementation must add a locked-down database-private schema and SECURITY DEFINER verification functions with a fixed search_path, keep the HMAC key inaccessible to `caller_runtime`, and convert every customer-data policy to call the verifier rather than trusting plain GUC values. Tests must include forged account IDs, altered issuer/subject, expired assertions, replay-window limits, missing context, and attempted direct GUC spoofing. Until those tests pass, the current RLS remains defense-in-depth only and the CALLER runtime role must not be connected to customer-facing traffic.


### HMAC-backed database tenant assertions (2026-12-29)

Added `caller-api/db/migrations/0005_signed_context_rls.sql` and applied its additive changes to CALLER Development only.

- Enabled the `pgcrypto` extension.
- Created a non-public `caller_private` schema and private `context_secret` table. `caller_runtime` has no table privileges on the secret store.
- Added SECURITY DEFINER verification functions with a fixed search_path: `caller_private.verified_identity_context()` and `caller_private.verified_account_id()`.
- Both functions validate a SHA-256 HMAC, exact signed payload structure, issuer/subject binding, UUID format, and a 60-second expiry window.
- Revoked PUBLIC execution and granted only the minimum function execution/schema usage to `caller_runtime`.
- Replaced customer-data RLS policies to rely on the verified functions rather than trusting a caller-supplied account ID GUC.
- Updated `api/caller/me.js` and `api/caller/wallet.js` to set signed identity/account payloads and signatures from the backend HMAC signer.

Verification performed:
- A test-only random secret was inserted into the Development private table, used to create a valid test signature, and deleted after the test.
- Under `caller_runtime`, the database accepted the valid identity and account assertion and returned the expected verified account UUID.
- A separate forged-payload test without the private signing key returned `identity_valid=false`, `verified_account_id=NULL`, and zero visible customer account/wallet/call rows.
- Confirmed RLS policies reference the verification functions.
- Confirmed the private secret table is not granted to `caller_runtime`; no secret remains stored.

Important remaining work:
- No production HMAC secret has been generated or configured. The API therefore fails closed until `CALLER_CONTEXT_HMAC_SECRET` is provisioned securely.
- Need complete valid-signature tests against fixture accounts/wallets, forged account-ID and issuer/subject substitution, expired assertions, direct GUC spoof attempts, and complete account bootstrap through the API.
- Review database ownership/function ownership and the current elevated `caller_app` role before production.
- No Vercel environment variables, deployment, Twilio, Paystack, Student Portal, or Revenue settings were changed.


### Verifier-owner hardening and signer tests (2026-12-29)

- Added migration `0006_private_verifier_owner.sql` and applied its ownership changes to CALLER Development.
- Created `caller_context_verifier` as a NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS role.
- Moved ownership of the private schema, HMAC secret table, and both SECURITY DEFINER verifier functions to that dedicated role. The runtime role retains only schema USAGE and function EXECUTE; direct SELECT on the secret table was denied in a runtime-role probe.
- A post-ownership test confirmed a correctly signed identity assertion still validates through the SECURITY DEFINER function.
- The elevated Neon `caller_app` migration/owner login remains privileged by its Neon-managed administrative membership. It is not an application runtime identity and must never be used in `CALLER_DATABASE_URL`. The API must use `caller_runtime`.
- Added migration `0007_exact_context_key_length.sql`; the private secret constraint now requires exactly 64 lowercase hex characters (32 bytes).
- Updated `api/_lib/caller-context.js` to enforce exactly 32-byte HMAC keys and UUID account IDs.
- Added Node test coverage in `caller-api/test/caller-context.test.mjs` for valid signatures, the 60-second TTL, invalid/missing keys, delimiter injection, and invalid account UUIDs. The test file is committed; it has not yet been executed in a full project build environment.

Remaining verification: execute the new Node tests and full repository build, validate complete API account bootstrap with fixture identities, and perform the full adversarial matrix (account substitution, issuer/subject substitution, expired and altered assertions, and direct GUC spoofing). Do not enable customer traffic until those pass and the production secret is provisioned securely.
