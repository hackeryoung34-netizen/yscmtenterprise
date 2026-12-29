# YSCMT CALLER API contract

**Status: specification only — no API server is deployed.**

This directory defines the first client/server contract for the separate YSCMT CALLER product. It is deliberately isolated from the existing YSCMT website, Student Portal, Social product, Revenue systems and Paystack webhook.

## Safety boundaries

- The OpenAPI server URL is a placeholder and must not be used by an app build.
- Calling remains disabled. The contract's health response requires `callingEnabled: false`.
- A call quote is informational; it does not reserve funds or start a call.
- The server must independently validate destination, account/KYC eligibility, route availability, tariff and available wallet funds.
- Wallet amounts are integer minor units (kobo); never use floating-point arithmetic for money.
- Call initiation must use an idempotency key and an atomic wallet reservation.
- Provider webhooks must be authenticated, replay-resistant and idempotent before they can update call or ledger state.
- Provider credentials, payment secrets and signing keys remain server-side.
- Do not expose raw destination numbers in ordinary activity responses; mask them.
- Do not trust a price, duration, call status or wallet balance supplied by the client.

## Readiness gates before live calls

1. Obtain and approve a written Nigeria route quote including taxes, minimum billing increments, caller-ID rules, fraud controls and service availability.
2. Confirm regulatory and operator arrangements with qualified Nigerian counsel and an appropriately licensed operator.
3. Select and approve an identity/KYC approach and data-retention policy.
4. Implement a dedicated backend and dedicated database; do not reuse Student Portal or Revenue databases.
5. Implement immutable ledger entries, atomic reservations, reconciliation and refund handling.
6. Implement signed provider callbacks, rate limits, abuse detection, monitoring and incident response.
7. Complete security, integration and failure-mode tests.
8. Obtain explicit approval before provisioning paid services, storing credentials, enabling live calls or deploying production infrastructure.

## Current scope

This file is an API design artifact. It does not create endpoints, accounts, database tables, payment flows, KYC checks, or provider connections.
