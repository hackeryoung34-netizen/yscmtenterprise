# YSCMT Caller

Cross-platform foundation for the YSCMT Caller product: iOS, Android and web, built with Expo + React Native.

## Current milestone

This branch contains the UI foundation and a browser-side Neon Managed Better Auth integration. The authentication code is present but has not yet been validated in a configured Vercel Preview build. Live calling, wallet payments, KYC, SMS, and telephony are not connected. The dial action is disabled and no payment can be taken.

## Account authentication (web build)

The profile screen now contains an email/password sign-up and sign-in flow backed by the dedicated YSCMT CALLER Neon Managed Better Auth instance. New accounts must verify their email with the one-time code sent by the configured auth service.

Before building the web app, set this public build-time variable:

```bash
EXPO_PUBLIC_NEON_AUTH_URL=https://<CALLER-NEON-AUTH-HOST>/<database>/auth
```

Use the Auth URL from the dedicated CALLER Neon branch only. Do not use the Student Portal or Revenue auth/database URLs, and do not put database credentials or server secrets in this variable. See `.env.example` for the variable name.

The current Neon auth SDK client is browser-only in this app. iOS and Android sign-in remain deliberately unavailable until native secure session storage and the supported native auth flow are implemented. KYC, wallet funding, payments, calling, SMS and admin operations remain disabled.

The exact browser origin must be added to the matching Neon Auth branch's trusted origins before sign-up/sign-in can work. The development branch trusts both `https://www.yscmtenterprise.ng` and `https://yscmt-caller.vercel.app`. Do not enable production authentication until the approved production origin, email delivery, session handling and API token verification are checked.

## Run locally

From this directory:

```bash
npm install
npm run start
```

For web:

```bash
npm run web
```

For iOS / Android, use Expo Go or development builds with the Expo CLI.

## Production gates before enabling calls or money

1. Select and contract a licensed voice/CPaaS provider that can legally terminate international-origin calls to Nigerian mobile networks.
2. Confirm the real wholesale tariff, taxes, FX exposure, rounding, connection fees, and customer-facing rate. The ₦13.75/min figure is a proposed target only, not a verified carrier rate.
3. Confirm Nigeria and origin-country telecom, privacy, consumer-protection, KYC/AML and data-retention obligations with qualified counsel and the provider.
4. Build the server-side call-control layer. Never place provider credentials in the app.
5. Implement account authentication, abuse prevention, call authorization, per-call limits, balance reservation, rating, final usage reconciliation and refunds.
6. Implement a separate payment integration with verified webhooks, idempotency, reconciliation and dispute/refund handling.
7. Design and test emergency-call handling, caller ID rules, consent and anti-spoofing controls with the provider.
8. Complete security, privacy, device, network, load and failure-mode tests before production rollout.
9. Publish through the Apple App Store and Google Play only after developer accounts, app signing, privacy disclosures and store review requirements are met.

## Data isolation

This app lives in its own directory and does not alter the existing YSCMT website routes, APIs, database schemas, Paystack webhooks, Student Portal or Social modules. Backend resources must be provisioned separately for YSCMT Caller.
