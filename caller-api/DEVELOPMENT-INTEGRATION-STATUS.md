# YSCMT CALLER — development integration status

Updated: 2026-12-29

## Neon development resources

- Neon project: `YSCMT-CALLER-Development`
- Project ID: `dawn-violet-47378619`
- Branch: `development`
- Branch ID: `br-delicate-water-bgnms8qg`
- Database: `callerdb`
- PostgreSQL: 18
- Dedicated database schema: 13 CALLER tables created by migration `0001_caller_core_schema.sql`.
- Migration was first prepared on an isolated temporary branch, inspected, and then applied only to the dedicated CALLER development branch.

## Managed Better Auth

Managed Better Auth has been provisioned on the same dedicated development branch, using the Better Auth provider.

- Auth base URL: `https://ep-super-hill-bgdk9351.neonauth.c-9.eu-central-1.aws.neon.tech/callerdb/auth`
- JWKS URL: `https://ep-super-hill-bgdk9351.neonauth.c-9.eu-central-1.aws.neon.tech/callerdb/auth/.well-known/jwks.json`
- Application name: `YSCMT CALLER`
- Trusted redirect domain: `https://www.yscmtenterprise.ng`
- Localhost access: disabled
- Email/password sign-in: enabled
- Email verification required: enabled
- Verification method: OTP
- Verification emails on sign-up/sign-in: enabled
- Session revocation on password reset: enabled
- OAuth providers: none configured for production use
- Email sender: Neon shared sender remains configured; a branded YSCMT SMTP sender still needs to be configured and tested before public launch.

No user accounts were created as part of provisioning. No auth secret was copied into source code or printed in this status document.

## Database route defaults

The `caller_route_config` table contains Nigeria (NG) and Morocco (MA). Both are disabled and have no tariff configured. This is intentional. The UI and API must continue to fail closed until route eligibility, tariffs, taxes, caller ID and Twilio Geo Permissions are confirmed.

## Current implementation boundaries

The database and Managed Better Auth service exist on the isolated development branch, but this does not yet mean the web/mobile app or API is connected.

Still required before end-to-end production readiness:

1. Add the current `@neon/auth` client SDK to the CALLER app and implement sign-up, sign-in, verification, password recovery, session and sign-out screens.
2. Use a same-site auth proxy or another verified first-party session approach for the YSCMT web domain; do not assume cross-site cookies will work in iOS Safari.
3. Connect API handlers to the dedicated database using a least-privilege runtime role, not the database owner.
4. Map the verified Managed Better Auth issuer + subject to an internal CALLER account and enforce ownership/roles server-side.
5. Add RLS or an equivalent proven isolation boundary; the 13 new application tables currently have RLS disabled and must not be exposed through a browser-facing Data API.
6. Implement database-enforced balanced journal posting, immutable posted journals, row locking, atomic reservations, idempotent settlement and reconciliation.
7. Implement the Paystack CALLER adapter separately from all existing YSCMT Paystack webhooks and settings.
8. Implement Twilio outbound call creation, signed status callbacks, call-state reconciliation, country-specific route and tariff checks.
9. Run PostgreSQL integration, auth, webhook replay, concurrency, abuse and failure-mode tests.
10. Configure production secrets through Vercel environment settings. Never put them in GitHub or browser bundles.

## Explicitly not done

- No Vercel environment variables have been added.
- No Vercel deployment was triggered.
- No source code has been merged into `main`.
- No Student Portal or Revenue database/resource was changed.
- No existing Paystack webhook, key or setting was changed.
- No Twilio credential, number, Geo Permission or account setting was changed.
- No live call, wallet top-up, refund or payout can be initiated.
