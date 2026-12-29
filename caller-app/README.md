# YSCMT Caller

Cross-platform foundation for the YSCMT Caller product: iOS, Android and web, built with Expo + React Native.

## Current milestone

This branch contains the first UI foundation only. It is deliberately **not connected to live calling, user authentication, wallet payments, KYC, SMS, or a telephony provider**. The dial action is disabled and no payment can be taken.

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
