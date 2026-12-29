# YSCMT CALLER — authentication integration

**Development status: Managed Better Auth is provisioned on the isolated CALLER development branch. The app and API are not yet connected to it.**

## Selected integration boundary

The API will verify short-lived JWTs issued by the dedicated Neon Managed Better Auth instance. Registration, sign-in, email verification, password recovery and session management remain with Neon Managed Better Auth; the CALLER API does not implement password storage or custom token signing.

The verifier is in `src/auth/neon-token.mjs`. It:
- Uses the configured JWKS endpoint and verifies the EdDSA signature.
- Requires the configured issuer and audience to match the Neon Auth origin.
- Rejects malformed, expired, incorrectly signed or incorrectly scoped tokens.
- Returns only the stable subject identifier to application code.
- Never logs or returns bearer tokens or provider error details.

Identity verification is not authorization. Every wallet, payment, KYC, call, messaging and admin operation must still enforce server-side account ownership, role and eligibility checks. The verified issuer + subject must be mapped to the internal CALLER account; do not assume the auth subject itself is the account ID.

## Dedicated development auth instance

- Provider: Managed Better Auth
- Application name: YSCMT CALLER
- Branch: `br-delicate-water-bgnms8qg`
- Database: `callerdb`
- Development Auth URL: `https://ep-super-hill-bgdk9351.neonauth.c-9.eu-central-1.aws.neon.tech/callerdb/auth`
- Development JWKS URL: `https://ep-super-hill-bgdk9351.neonauth.c-9.eu-central-1.aws.neon.tech/callerdb/auth/.well-known/jwks.json`
- Trusted redirect origin: `https://www.yscmtenterprise.ng`
- Localhost: disabled
- Email/password: enabled; email verification required using OTP; session revocation on password reset enabled.
- Email sender: Neon shared sender remains in place; branded YSCMT SMTP is not configured yet.

These URLs are configuration identifiers, not credentials. No auth secret is stored in this repository.

## Required server environment

Set these only in the dedicated YSCMT CALLER API deployment:
- `NEON_AUTH_BASE_URL` — the dedicated CALLER Managed Better Auth URL.
- `NEON_AUTH_JWKS_URL` — the JWKS URL supplied by that same CALLER auth instance.
- `CALLER_DATABASE_URL` — a least-privilege CALLER runtime connection, never the database owner connection.

Do not use Student Portal or Revenue database/auth settings. Never put database credentials or provider secrets in the iOS, Android or browser bundle.

## Required client integration

Use the current Neon Managed Better Auth SDK (`@neon/auth`) rather than constructing a custom password/session system. For web, implement a same-site first-party auth proxy or another tested first-party cookie strategy; do not assume cross-site cookies work reliably in iOS Safari. For native iOS/Android, use a documented secure token-storage approach and short-lived JWTs. Retrieve the JWT for protected API calls and send it as a Bearer token.

## Production activation sequence

1. Complete the client SDK integration and sign-up/sign-in/OTP verification/password recovery/session/sign-out screens.
2. Configure and test a branded email sender for YSCMT.
3. Set the server environment variables in the dedicated API deployment and verify the issuer/JWKS pair belongs to this same auth instance.
4. Implement issuer + subject to internal account mapping and load roles/status from trusted database records for each privileged action.
5. Implement least-privilege database access and a proven row-isolation boundary.
6. Complete integration, abuse, session revocation, recovery and security review before enabling customer accounts.

## Not yet done

- The CALLER app has not yet been connected to the auth SDK.
- No production Vercel environment variables have been set.
- No API deployment has been made.
- No user account has been created.
- No OAuth provider or branded SMTP sender has been configured.
- No live calls, top-ups, refunds or payouts are enabled.
- No existing YSCMT project or database was touched.
