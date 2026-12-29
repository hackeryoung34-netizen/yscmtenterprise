# Payment reconciliation runbook

Status: read-only domain helper and policy. No provider export, live ledger or scheduled reconciliation job is connected.

## Reconciliation checks

The helper in `src/payments/reconciliation.mjs` compares normalized provider settlements with posted ledger top-up credits by unique payment reference. It reports:
- matched settlements;
- provider settlements with no ledger credit;
- ledger credits with no provider settlement;
- amount mismatches;
- duplicate provider settlement records;
- duplicate ledger credit records.

Inputs must come from trusted server-side provider and database adapters. Do not feed client-submitted records or raw unverified webhook payloads into this helper.

## Operational handling

1. Fetch provider settlement records for a bounded time window, including pagination and the provider's stable transaction reference.
2. Fetch CALLER ledger credit records for the same window, allowing for settlement/ledger posting delays.
3. Normalize timestamps, references, statuses, currency and amounts into integer kobo.
4. Run reconciliation and persist the report as an auditable operational record.
5. Investigate every exception. Never auto-credit, auto-debit, delete, rewrite or silently repair financial records from a reconciliation result.
6. For a confirmed missing credit, use an approved idempotent compensating/posting workflow after independent provider verification.
7. For an unexplained ledger credit, freeze further affected operations as policy requires and investigate before any reversal.
8. Re-run reconciliation after a reviewed correction and retain both reports.

## Database and concurrency requirements

- Unique index on (provider, provider_event_id).
- Unique index on (provider, payment_reference) for settled top-ups, subject to provider semantics.
- Unique index on internal idempotency key.
- A single database transaction claims the event, posts all journal lines, records the payment state and audit row.
- Use transaction isolation/row locking to prevent concurrent duplicate credits and over-refunds.
- Reconciliation is detection, not a substitute for atomic writes, webhook signature verification or provider-side verification.

Do not connect this workflow to YSCMT's existing Paystack webhook or Revenue database. A dedicated CALLER database, provider adapter and approved operational access are prerequisites.
