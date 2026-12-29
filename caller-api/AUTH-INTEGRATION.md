# YSCMT CALLER — authentication integration

**Development status: Neon Managed Better Auth is provisioned and the web client integration is present on the dedicated feature branch. It has not been deployed or end-to-end tested.**

## Selected integration boundary

The API verifies short-lived JWTs issued by the dedicated Neon Managed Better Auth instance. Registration, sign-in, email verification, password recovery and session management remain with Neon Managed Better Auth; the CALLER API does not implement password storage or custom token signing.

The verifier is in `src/auth/neon-token.mjs`. It uses the configured JWKS endpoint, pins EdDSA, validates issuer and audience against the Auth origin, rejects expired or malformed tokens, and returns only the stable subject identifier. Identity verification is not authorization: protected actions must still resolve the verified issuer + subject to an internal CALLER account and load status/roles from trusted database records.

## Dedicated development auth instance

- Provider: Managed Better Auth
- Application name: YSCMT CALLER
- Branch: `br-delicate-water-bgnms8qg`
- Database: `callerdb`
- Development Auth URL: `https://ep-super-hill-bgdk9351.neonauth.c-9.eu-central-1.aws.neon.tech/callerdb/auth`
- Development JWKS URL: `https://ep-super-hill-bgdk9351.neonauth.c-9.eu-central-1.aws.neon.tech/callerdb/auth/.well-known/jwks.json`
- Trusted origin: `https://www.yscmtenterprise.ng`
- Localhost access: disabled
- Email/password sign-in: enabled; email verification required using OTP; session revocation on password reset enabled.
- Email sender: Neon shared sender remains configured; branded YSCMT SMTP still needs to be configured and tested.

## Client and same-site proxy

- `caller-app/src/auth.ts` initializes the current `@neon/auth` client.
- `caller-app/src/components/AuthPanel.tsx` provides web sign-up, sign-in, email OTP verification and sign-out UI.
- `vercel.json` includes a same-site `/caller-auth` rewrite to the dedicated Neon Auth endpoint, so the browser uses the YSCMT site origin rather than relying directly on third-party cookies.
- Native iOS/Android sign-in remains disabled in the UI until secure native token storage is implemented and tested.

The same-site rewrite is source configuration only; it has not been deployed or tested in iOS Safari. Confirm cookie forwarding, OTP delivery, session persistence, sign-out and token refresh on the actual production domain before enabling customer accounts.

## API integration

- `api/_lib/caller-auth.js` validates Bearer tokens through the existing Neon JWKS verifier.
- `api/_lib/caller-db.js` expects a dedicated `CALLER_DATABASE_URL`.
- `api/caller/me.js` creates the internal account, identity mapping and empty NGN wallet on first authenticated access.
- `api/caller/wallet.js` reads the posted-ledger balance.
- `api/caller/quote.js` returns a quote only when the country route has an approved enabled tariff.
- `api/caller/calls.js` remains fail-closed and returns 503.

## Required server environment

Set only in the dedicated YSCMT CALLER API deployment:
- `NEON_AUTH_BASE_URL`
- `NEON_AUTH_JWKS_URL`
- `CALLER_DATABASE_URL` (least-privilege runtime role, not the database owner)

Never use Student Portal or Revenue database/auth settings. Never put database credentials or provider secrets in the iOS, Android or browser bundle.

## Not yet done

- No Vercel environment variables have been added and no deployment was triggered.
- No production auth or API integration test has been completed.
- No branded SMTP sender has been configured.
- No native iOS/Android secure token storage is implemented.
- No RLS or equivalent database isolation boundary is enabled; the CALLER application tables must not be exposed through a browser-facing Data API.
- Ledger posting enforcement, Paystack settlement, Twilio voice integration and production compliance remain outstanding.
- No live call, wallet top-up, refund or payout is enabled.
