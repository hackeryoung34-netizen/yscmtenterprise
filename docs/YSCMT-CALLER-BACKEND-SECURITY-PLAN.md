# YSCMT Caller — backend and security design (proposal only)

Status: design document; not implemented. No database, identity provider, payment provider, KYC vendor or telephony provider has been connected.

## Isolation boundary
YSCMT Caller must have its own:
- Neon project and credentials (not a branch/schema in the Student Portal or Revenue databases).
- API deployment and environment variables.
- Authentication configuration and signing secrets.
- Payment webhook endpoint and provider keys.
- Voice provider account, webhook signing secret and call-control credentials.
- Admin roles and audit trail.

No existing YSCMT Social, Student Portal, Paystack webhook, website routes or production environment variables are to be reused or changed as part of this project without a separate explicit approval.

## Proposed service boundaries
1. Identity service — registration, verified email/phone, sessions, device/session revocation and account recovery.
2. Profile service — minimal user profile and consent records.
3. KYC adapter — provider-hosted or tokenized verification flow; avoid storing identity-document images unless a documented legal necessity and retention policy are approved.
4. Wallet ledger — append-only, double-entry accounting. Never use a mutable balance as the sole source of truth.
5. Payment adapter — create payment intents server-side, verify signed webhooks, enforce idempotency, reconcile settlements and support refunds.
6. Voice orchestration — server authorizes each call, checks user/account status and available credit, reserves funds, instructs the provider, records provider event IDs and reconciles final billable duration.
7. Messaging — separate rate limits, abuse reporting, block controls and retention rules.
8. Admin console — least privilege, MFA, audited actions and no direct ability to edit ledger history.

## Critical call flow
1. Authenticated client asks the API to start a call with a normalized +234 destination.
2. API checks account/KYC state, country eligibility, destination allowlist, fraud/risk rules and current provider route.
3. API obtains a fresh quote from the server-side rate card and checks available spendable balance.
4. API reserves a maximum authorized amount in a database transaction.
5. API creates the provider call using server-held credentials and a unique idempotency key.
6. Signed provider callbacks update call state. Duplicate/out-of-order callbacks must be safe.
7. At call completion, API calculates the charge from verified provider usage and the versioned rate card, posts ledger entries, releases unused reserve and creates a receipt.
8. If usage cannot be reconciled, the call is quarantined for review; never guess a charge.

## Ledger invariants
- Every posted transaction balances: total debits equal total credits.
- Posted ledger entries are immutable; corrections use compensating entries.
- Payment webhooks and call events are idempotent.
- Client apps never submit the authoritative amount to charge.
- No wallet top-up is spendable until the payment provider confirms settlement according to the agreed risk policy.
- A failed or unanswered call must not be charged as a completed conversation; provider billing rules and customer refund policy must be explicit.

## Security controls
- Keep all provider secrets on the server; never embed them in iOS, Android or web bundles.
- Use TLS, secure session cookies/tokens, short-lived access tokens and refresh-token rotation.
- Enforce authorization on every API request; admin privileges are server-checked.
- Apply per-account, per-device, per-IP and destination velocity limits; detect premium-rate abuse and unusual call patterns.
- Protect webhooks with signature verification, timestamp/replay checks and idempotency.
- Store only the minimum personal data needed; encrypt sensitive fields and restrict staff access.
- Keep structured audit logs for admin, KYC, payment and call state transitions; do not log secrets or full payment credentials.
- Add data export/deletion and retention processes after legal review.
- Perform dependency scanning, secret scanning, API authorization tests and penetration testing before launch.

## Proposed first API surface (not yet implemented)
- POST /v1/auth/register
- POST /v1/auth/login
- POST /v1/auth/refresh
- POST /v1/auth/logout
- GET /v1/me
- PATCH /v1/me
- GET /v1/wallet
- GET /v1/wallet/transactions
- POST /v1/payments/intents
- POST /v1/calls/quote
- POST /v1/calls
- GET /v1/calls
- GET /v1/calls/:callId
- POST /v1/provider/voice/events (signed provider callback)
- POST /v1/provider/payments/events (signed payment callback)

All routes require explicit request/response schemas, authorization rules, rate limits and automated tests before implementation.

## Not in scope until explicit approval
- Creating or modifying a production database.
- Adding production secrets or connecting live provider accounts.
- Enabling live payments, top-ups, KYC collection, virtual number purchases or PSTN calls.
- Changing existing YSCMT Paystack webhooks or production deployment configuration.
- Publishing the app to public stores.
