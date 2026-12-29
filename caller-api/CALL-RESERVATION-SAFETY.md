# Call wallet reservation and release safety

Status: pure planning helpers only. No wallet balance is read or changed, no ledger journal is posted, and no payment or voice provider is connected.

## Reservation lifecycle

- `pending`: quote accepted by the trusted API; funds are not yet reserved.
- `reserved`: a database transaction has atomically moved the maximum call amount from available to reserved funds.
- `settled`: trusted provider duration has been billed within the reserved cap; unused funds are released.
- `released`: the call failed/cancelled before billable usage and the full reservation is returned.
- `exception`: an inconsistency requiring manual review; never auto-debit beyond the reservation.

## Required atomic transaction

A production implementation must perform each transition in one database transaction:
1. Lock the wallet and reservation rows (or use an equivalently proven concurrency strategy).
2. Verify account ownership, active status, KYC/risk eligibility and reservation state.
3. Enforce unique idempotency key and request fingerprint.
4. Confirm available balance before reserving.
5. Insert balanced journal lines and update reservation state atomically.
6. Commit before contacting the voice provider.
7. For settlement, verify authoritative provider duration and calculate the charge server-side.
8. Debit reserved funds by the reserved amount, credit call-cost/clearing accounts by actual charge, and credit available wallet by unused amount. The final journal must balance.
9. For a verified failed call, release the full reserved amount once.
10. Reconcile provider call records against ledger journals; never auto-repair discrepancies.

## Important accounting model gap

The current proposed schema models ledger entries as wallet-account-only lines and does not yet define a reviewed general-ledger account model for call costs, provider clearing, fees and platform revenue. Therefore, the plan outputs are conceptual debit/credit amounts, not ready-to-post journal entries. A general-ledger account design and migration review are required before live settlement.

## Failure and replay behavior

- Duplicate reserve, release or settlement requests must return the already persisted result using the idempotency record; never post a second journal.
- A release requires verified provider failure or a separately approved cancellation policy.
- A charge greater than the reserved cap is an exception; do not debit additional funds automatically.
- A terminal reservation cannot be reopened.
- Network timeouts after provider initiation require provider-side status lookup before releasing funds; do not assume the call failed.
- Any mismatch between provider usage and ledger state goes to manual reconciliation.

The helper module validates and plans transitions only. Production readiness requires durable storage, locks, database constraints, complete general-ledger accounts, signed callbacks, provider lookups, concurrency tests and operational review.
