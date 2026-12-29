# YSCMT CALLER identity, database roles and RLS design

**Status: security design only. No Neon Auth configuration, SQL policy or database role has been created or changed.**

## Separate authentication from authorization

The current `src/auth/neon-token.mjs` verifies a JWT and returns a stable subject identifier. The current `src/auth/authorization.mjs` applies application-level account, role and ownership checks. These are useful building blocks, but they do not by themselves enforce database tenant isolation.

A valid identity token does not automatically authorize access to a wallet, payment, call record, ledger entry or admin function.

## Required identity mapping

- Treat the verified token subject as an external identity-provider subject, not as a customer account ID unless a deliberate immutable mapping guarantees that relationship.
- Create a dedicated mapping between provider subject and internal CALLER account ID.
- Enforce uniqueness for the provider/issuer plus subject pair.
- Never accept an account ID, role, KYC state or admin flag from a client as authoritative.
- Resolve role and account status from trusted server-side records on every protected operation (or a rigorously invalidated authorization cache).
- Define account linking, identity deletion, account suspension and recovery procedures before enabling registration.
- Admin access must require a separately controlled server-assigned role and stronger authentication; a user-editable profile field must never grant privilege.

## Token verifier review requirements

Before connecting Neon Auth:
- Confirm the actual issuer, audience, signing algorithm, JWKS URL and key-rotation behavior against the configured Neon Auth deployment.
- Do not assume that every deployment uses the same audience convention; validate real signed test tokens from the dedicated CALLER Auth instance.
- Test expired, not-yet-valid, wrong-issuer, wrong-audience, wrong-algorithm, malformed and unknown-key tokens.
- Bound token size and verification time; cache JWKS safely and handle key rotation without fail-open behavior.
- Do not log tokens or return detailed verification failures to clients.
- Keep authentication endpoints protected by rate limits and abuse monitoring.

The current verifier's EdDSA and issuer/audience assumptions must be verified against the actual configured Neon Auth instance before use. Neon Auth has not been enabled for this project.

## Database role separation

Use distinct roles for:
1. Schema owner / migration role — used only for reviewed migrations; never used by the application.
2. Runtime API role — minimum DML permissions only; not owner, not superuser, and no BYPASSRLS.
3. Read-only operational role — limited access to approved monitoring views, if required.
4. Backup/restore role — controlled outside normal application request paths.

Revoke unnecessary privileges from PUBLIC. Restrict sequence access, function execution, schema creation and default privileges explicitly. The runtime role must not be able to alter tables, disable triggers, change ownership, create policies or assume the migration role.

If SECURITY DEFINER functions are needed, use a fixed safe search_path, fully qualify referenced objects, restrict EXECUTE grants and review each function as privileged code.

## RLS design constraints

RLS must be enabled and forced on every tenant-owned table where supported by the ownership model. Policies must deny by default. Test both SELECT and write paths, including INSERT, UPDATE and DELETE.

Do not assume a user-settable PostgreSQL custom setting is a secure identity boundary. A shared runtime role that can execute arbitrary SQL may set its own tenant variable. Before relying on transaction-local identity context:
- Document exactly which trusted server component sets it.
- Ensure clients cannot submit SQL or choose the identity value.
- Use transaction-local settings and reset/rollback behavior so pooled connections cannot leak identity.
- Restrict the runtime role and query surface to parameterized, reviewed operations.
- Test malicious attempts to change identity context.
- Consider database-side verification using a signed, short-lived identity assertion if compatible with the chosen architecture; design and review this separately rather than inventing an unverified mechanism.

## Tenant ownership rules

- Every user-owned record must carry a stable internal account/tenant key or derive ownership through a constrained parent relationship.
- Foreign keys must prevent cross-tenant references.
- Ownership must be checked in both application logic and database policies.
- Support/admin access must be narrowly scoped, audited and justified; do not create a blanket support bypass.
- Background jobs and webhook handlers need explicit service identities and only the permissions needed for their job.

## Connection pooling and transactions

Document Neon connection pooling mode and driver behavior before implementation. Every operation that sets identity context and performs tenant-scoped queries must execute within one explicit transaction on the same connection. Do not assume session state survives pooling. Ensure rollback on errors and test reuse of pooled connections across different users.

## Required negative tests

- No identity context: access denied.
- User A reads/writes User B's account, wallet, payment, call and audit rows: denied.
- Client attempts to set another user's identity context: denied.
- Runtime role attempts DDL, role changes, trigger changes or RLS bypass: denied.
- A pooled connection used by User A then User B has no residual context.
- Suspended/restricted accounts cannot initiate protected operations.
- User-controlled profile fields cannot elevate a role.
- Invalid or rotated signing key never causes fail-open authentication.

## Approval gates

Do not create auth users, enable Neon Auth, create database roles, apply RLS policies, store secrets or set production environment variables as part of this design-only stage. Each is a separate state-changing step requiring explicit approval and verification.
