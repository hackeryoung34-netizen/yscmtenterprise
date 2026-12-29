# YSCMT Caller — foundation and release boundaries

## Product
- Brand: YSCMT CALLER
- Tagline: CALL NIGERIA FROM ANYWHERE
- Platforms: iOS, Android and web
- Owner: YSCMT ENTERPRISE

## Architecture direction
- Client: Expo + React Native + React Native Web.
- Backend: a dedicated API and dedicated Neon project/branch; do not reuse Student Portal or Revenue databases.
- Identity: dedicated auth tenant/configuration and server-verified sessions.
- Voice: integrate a licensed CPaaS/VoIP provider only after coverage, legal eligibility and rates are confirmed.
- Payments: separate payment account/configuration and isolated webhooks; do not reuse existing YSCMT Paystack endpoints without an explicit separate review.
- Admin: role-protected console with audit logs and least-privilege access.

## Milestone 0 — completed in this branch
- Expo cross-platform project skeleton.
- Initial mobile-first screens: Home, Dial, Wallet, Activity and Profile.
- Dial and payment controls are disabled to prevent implying that real service is active.
- No production secrets, schema migrations, external provider credentials or live deployment changes.

## Milestone 1 — next
- Confirm CPaaS/telephony provider and target countries.
- Confirm legal and commercial availability for calls terminating to Nigerian mobile networks.
- Create separate development Neon project and design schema after provider requirements are known.
- Implement auth and server-side account controls.
- Add integration tests with provider sandbox; no customer charges.

## Release rule
No production call routing, paid top-ups, special-number purchases, KYC collection or public claims of active calling until the provider contract, verified pricing, compliance review, security testing and store approvals are complete.
