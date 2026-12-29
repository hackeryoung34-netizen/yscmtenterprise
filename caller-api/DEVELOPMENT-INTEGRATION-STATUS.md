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
