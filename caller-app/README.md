# YSCMT Caller

Cross-platform foundation for YSCMT Caller: iOS, Android and web, built with Expo + React Native.

## Current milestone

The web client now has source integration for Neon Managed Better Auth email/password sign-up, sign-in, email OTP verification and sign-out. The API source includes authenticated account bootstrap, wallet read and route quote endpoints. The CALLER API is still not deployed or connected to production environment variables. The web auth proxy and session behavior have not yet been tested on the production domain.

Native iOS and Android sign-in remains disabled until secure native token storage is implemented and verified. Live calling, wallet funding, KYC and messages are not enabled.

## Data isolation

CALLER uses its own Neon project and database. Its API expects a separate `CALLER_DATABASE_URL` and separate Neon Auth URLs. Never reuse Student Portal or Revenue credentials. Provider secrets must remain server-side and must never be bundled into the app.

## Production gates

1. Configure a least-privilege runtime database role and environment variables.
2. Test sign-up, email OTP, sign-in, session refresh and sign-out through the same-site auth proxy, especially on iOS Safari.
3. Implement server-side role/ownership enforcement and database row isolation.
4. Complete atomic wallet ledger posting, reservations, settlement, refunds and reconciliation.
5. Implement a separate Paystack integration with raw-body signature verification, provider transaction lookup and idempotency.
6. Implement Twilio call creation, signed status callbacks, route tariffs, caller-ID checks and fraud limits.
7. Confirm Nigeria and Morocco telecom/regulatory/operator requirements and actual carrier pricing.
8. Complete PostgreSQL, security, abuse, failure-mode and end-to-end tests.
9. Obtain explicit approval before production deployment, enabling payments or enabling live calls.
