# YSCMT CALLER — authentication integration

Status: server-side token verification module added; authentication is not yet connected to a live Neon project or API deployment.

## Selected integration boundary

The API verifies short-lived JWTs issued by a dedicated Neon Managed Better Auth instance. Registration, sign-in, email verification, password recovery and session management remain with the managed authentication service; the CALLER API does not implement password storage or custom token signing.

The verifier is in `src/auth/neon-token.mjs`. It:

- Uses the configured JWKS endpoint and verifies the EdDSA signature.
- Requires the configured issuer and audience to match the Neon Auth origin.
- Rejects malformed, expired, incorrectly signed or incorrectly scoped tokens.
- Returns only the stable account identifier to application code.
- Never logs or returns bearer tokens or provider error details.

Identity verification is not authorization. Every wallet, payment, KYC, call, messaging and admin operation must still enforce its own server-side account ownership, role and eligibility checks.

## Required server environment

Set these only in the dedicated YSCMT CALLER API deployment:

- `NEON_AUTH_BASE_URL` — the dedicated CALLER Neon Managed Better Auth base URL.
- `NEON_AUTH_JWKS_URL` — the JWKS URL supplied by that same CALLER auth instance.

Both values must be HTTPS URLs. Never use the Student Portal or Revenue database/auth configuration. Never put server environment values in the iOS, Android or browser bundle.

## Production activation sequence

1. Approve and provision a separate YSCMT CALLER Neon project and enable Managed Better Auth with Better Auth on its own branch.
2. Configure production trusted origins for the approved CALLER website and mobile deep-link origins; disable localhost for production.
3. Configure verified email delivery and account recovery with an approved sender/provider.
4. Set the two environment variables in a dedicated API deployment and verify the issuer/JWKS pair belongs to the same auth instance.
5. Connect the mobile and web clients to the managed auth client and obtain short-lived access JWTs through its supported token flow.
6. Enforce user identity and ownership on every protected API route; implement role checks separately.
7. Complete integration, abuse, session revocation, recovery and security review before enabling customer accounts.

## Not done

No Neon project, auth instance, user, OAuth app, email sender, API deployment, production environment variable, secret or database schema was created or changed by this code commit. No existing YSCMT project was touched. This module does not make registration or login live until the dedicated service is provisioned and connected.
