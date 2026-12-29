# YSCMT CALLER webhook trust boundary

**Status: implementation contract only. No provider webhook is connected or enabled.**

The existing pure functions in `src/voice-provider-events.mjs` and `src/payments/settlement.mjs` accept boolean flags such as `signatureVerified`, `providerAccountVerified` and `verifiedByProvider`. Those booleans are assertions, not cryptographic proof. The functions are safe only as internal validators when their inputs are produced by a trusted server-side provider adapter. They must never be called directly with browser input, mobile-app input, query parameters, or an untrusted HTTP body.

## Required request pipeline

1. Receive the provider callback on a dedicated server endpoint over HTTPS.
2. Preserve the exact raw request bytes before JSON parsing or body transformation.
3. Enforce request size limits, content type, allowed methods and provider-specific endpoint configuration.
4. Verify the provider signature using the provider's documented algorithm and secret/public key against the exact raw bytes. Reject missing, malformed or invalid signatures.
5. Validate signed timestamp and replay window where the provider supports it. Persist provider event IDs under a unique constraint for durable idempotency.
6. Verify the provider/merchant account identity against server-side configuration and, for payment events, fetch the transaction from the provider's authenticated API where supported.
7. Validate event schema, provider event ID, provider call/payment ID, amount, currency, merchant account, reference and allowed state transition.
8. Resolve the internal call/payment reference from server-owned records. Never trust a client-supplied internal ID.
9. In one database transaction, claim idempotency, record the verified event, apply the allowed state transition and post any required balanced ledger journal.
10. Acknowledge only after durable commit. Duplicate delivery must be safe and must not create a second credit, debit, call charge or state transition.

## Trust boundary requirements

- The provider adapter is the only module allowed to produce verified normalized events.
- Verification results should be represented by a private, server-created value/object or passed directly from the adapter to the domain service. Do not expose a public JSON field that allows a caller to set `signatureVerified: true`.
- Keep provider secrets in server-only environment configuration. Never ship them to Expo/browser bundles, logs, error responses or client-visible configuration.
- Use constant-time signature comparison where applicable and follow provider-specific canonicalization rules exactly.
- Verify the merchant account against a configured expected value, not against a value supplied by the event alone.
- Do not accept events solely because a browser redirect says payment succeeded.
- Do not let callback arrival order roll a call backwards. Define a monotonic transition table and reconcile out-of-order events with provider state.
- Treat callback retries as expected. A unique provider event key plus transaction-level locking/constraints must prevent duplicate financial effects.
- Log correlation IDs and safe provider references only. Redact phone numbers, tokens, signatures, payment details and raw payloads.

## Provider-specific implementation is still required

This contract does not choose a voice or payment provider and does not implement a signature algorithm. Each provider adapter must be reviewed against its current official documentation and tested with authentic test vectors, invalid signatures, stale timestamps, replayed events, wrong merchant accounts, malformed payloads and duplicate deliveries.

## Current code caveat

The existing normalizers are pure validation helpers; they do not perform HTTP signature verification, provider API lookups, durable replay protection, database transactions or ledger posting. Keep calling and payment processing disabled until those controls exist and have passed integration tests.
