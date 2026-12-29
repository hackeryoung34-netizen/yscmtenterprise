# Call session lifecycle policy

Status: domain-level design and pure helper functions only. No provider call, wallet reservation, persistence, or live billing is connected.

## Intended lifecycle

`quoted -> funds_reserved -> provider_requested -> ringing -> in_progress -> completed`

Safe terminal paths:
- `quoted -> cancelled|failed`
- `funds_reserved -> cancelled|failed`
- `provider_requested|ringing -> cancelled|failed|completed`
- `in_progress -> failed|completed`

Terminal states cannot be reopened. Provider events must be authenticated, deduplicated and applied through a trusted transaction before changing persisted state.

## Required server-side sequence

1. Authenticate identity and load account status, KYC status and risk limits.
2. Confirm the quote belongs to the authenticated account, is unexpired, and has not already been consumed.
3. Recalculate tariff and destination route on the server; never trust client price or duration.
4. Atomically reserve the maximum quoted amount with an idempotency key.
5. Create the provider call only after the reservation transaction commits.
6. Verify callback signatures and reconcile provider call identifiers and event sequence.
7. Use trusted provider duration and the server tariff to calculate the charge.
8. Post the charge and release unused reservation atomically using balanced ledger journals.
9. If provider initiation fails, release the reservation exactly once and record the reason.

## Billing rules in this foundation

- Money is represented as integer NGN minor units (kobo).
- The pure billing helper rounds any started minute upward; the commercial tariff and rounding policy require explicit product approval before customer disclosure.
- Charge cannot exceed the reserved maximum. An overage is an exception requiring review, not an automatic extra debit.
- Zero duration produces zero charge.
- Client-reported duration, call status, provider IDs and billing amounts are untrusted.
- No arbitrary price (including the proposed ₦13.75/minute) is hardcoded here.

## Production gaps

Before real calls: implement durable session storage, atomic reservation and release, provider adapter, callback signature verification, event replay protection, provider status reconciliation, timeouts, retry/circuit-breaker behavior, emergency stop, privacy-safe logs, operational monitoring and end-to-end tests.

The current functions are deterministic domain helpers, not a complete call service. They do not move money or connect calls. Keep calling disabled until all production and regulatory gates are reviewed and approved.
