# CALLER database access-control and privacy design

Status: design only. No database roles, grants, RLS policies, auth project or secrets have been created.

## Trust boundaries

- Mobile/web clients must never connect directly to PostgreSQL.
- All database access passes through the dedicated CALLER API using a server-held credential.
- The API authenticates the caller, loads account and resource ownership from the database, then applies authorization on every request.
- Client-supplied account IDs, roles, wallet balances, payment statuses and KYC decisions are untrusted.
- Do not use a freely writable PostgreSQL custom setting as the sole source of user identity for RLS. A client able to issue arbitrary SQL may be able to spoof such a setting.
- If transaction-scoped identity is used for RLS, the application role must be restricted to trusted API code and the mechanism must be reviewed against direct SQL, pooled connections and transaction-pooling behavior.

## Database roles (proposed separation)

1. **Schema owner / migration role** — used only for reviewed migrations; never used by the running API.
2. **API runtime role** — least privilege; no ownership, superuser, BYPASSRLS, CREATE, trigger-disable or schema-alter privileges.
3. **Read-only reporting role** — access only to reviewed views and masked operational data.
4. **Break-glass operator role** — disabled by default, time-limited, MFA-protected, approved and fully audited.

Never place migration or break-glass credentials in mobile/web bundles, logs, Git, or client-visible environment variables.

## Row-level access policy requirements

Before any user-facing database access is enabled:
- Enable and FORCE ROW LEVEL SECURITY on tables containing user/account data where appropriate.
- Add explicit policies for SELECT, INSERT, UPDATE and DELETE separately; default deny.
- Derive ownership from a verified server-side identity and trusted account mapping.
- Ensure support/admin access is a separate policy path, with explicit role, purpose, audit event and least privilege.
- Wallet and ledger tables should not permit users to write their own financial rows. Only a narrow server-side posting workflow may create financial entries.
- Users may read only their own safe wallet summary and masked transaction history.
- Do not expose payment provider payloads, internal risk signals, other users' account details or raw KYC documents through ordinary API responses.
- Test policies using the actual runtime role, not the schema owner or database superuser.

## Privacy and retention

- Store the minimum personal data required for service and legal obligations.
- Keep identity/KYC documents in a dedicated restricted storage design, not in general ledger rows.
- Encrypt sensitive data in transit and at rest; separately manage and rotate keys.
- Never log passwords, bearer tokens, API keys, payment secrets, full card data, full identity documents or unnecessary full phone numbers.
- Mask phone numbers and payment references in routine logs and user activity.
- Define retention, access, correction and deletion rules with qualified privacy/legal review before collecting real KYC data.
- Account closure must not cascade-delete financial records subject to accounting, fraud or legal retention requirements.

## Required authorization tests

- unauthenticated access is denied;
- user A cannot read or change user B's profile, wallet, calls, messages or KYC;
- changing account IDs in request bodies/paths does not bypass ownership checks;
- client-provided role values never grant support/admin access;
- suspended/restricted accounts are denied according to policy;
- API runtime role cannot disable RLS, mutate posted ledger rows or access migration credentials;
- pooled connections do not leak identity context between requests;
- support/admin reads and writes create auditable events.

This design is not a substitute for implemented and independently tested policies. Do not deploy or collect personal data until the dedicated CALLER database, auth integration, grants, RLS and tests are complete.
