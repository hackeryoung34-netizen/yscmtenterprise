# CALLER call-session and billing reconciliation

Status: operational design only. This document does not connect a provider, database, wallet, scheduler or live call service.

## Purpose

Compare three independently sourced records for each internal call:

1. The CALLER call session and its accepted state transitions.
2. The voice provider's authenticated call-detail/event records.
3. The CALLER posted wallet ledger entries for reservation, final charge and unused-reservation release.

Use the immutable internal call ID as the primary correlation key. Store provider account ID and provider call ID as a separate, unique provider mapping. Do not correlate calls using a phone number alone.

## Required normalized fields

- Internal call ID and account ID.
- Provider name, provider account ID and provider call ID.
- Provider event IDs, event timestamps and event sequence/version when supplied.
- Final provider disposition and billable duration in seconds.
- Server-calculated tariff version and rate in integer NGN kobo.
- Reserved maximum amount, final charge and released remainder in integer kobo.
- Ledger journal IDs and idempotency keys for reservation, settlement and release.
- Reconciliation window, report ID and reviewer/audit reference.

Never put full destination numbers, authentication tokens, webhook signatures or KYC documents in routine reconciliation reports. Use masked destinations only when operationally necessary.

## Reconciliation invariants

For each call that reaches a terminal state:

- There must be exactly one internal call session.
- Provider account and provider call IDs must map to that same internal call.
- Duplicate provider events must be recognized by provider + provider event ID and must not repeat a state transition or ledger write.
- A completed call must have a provider-authenticated final duration/disposition before final billing.
- The final charge must be calculated by trusted server logic from the approved tariff version and must not exceed the reserved maximum.
- The reservation must be accounted for exactly once: final charge plus eligible released remainder must equal the reserved amount.
- A failed or cancelled call may release funds only after the provider outcome is sufficiently final and authenticated under the provider-specific policy.
- Every financial movement must reference the internal call ID and use a unique idempotency key.
- No call may be charged twice, released twice, or both charged and fully released.

If the provider bills in increments or reports billable duration separately from connected duration, preserve both values and apply only the contractually approved billing field. Do not infer billable duration from webhook arrival time.

## Exception categories

Flag, do not auto-correct:

- Provider call with no internal call session.
- Internal session with no provider call after the allowed initiation window.
- Provider account/call ID mismatch.
- Conflicting or out-of-order terminal events.
- Completed provider call with missing or invalid duration.
- Session marked completed while provider reports failed, busy or no-answer.
- Ledger reservation missing, duplicated or greater than the approved quote.
- Final debit missing, duplicated, or different from the server-calculated charge.
- Released remainder missing, duplicated, or inconsistent with reservation less final charge.
- Any ledger movement without a matching internal call ID.
- Any amount exceeding the reservation or safe integer range.

## Safe review workflow

1. Select a bounded UTC time window and record the provider account and export cursor.
2. Fetch provider call-detail records and authenticated event history using provider-side pagination.
3. Fetch CALLER sessions, provider-call mappings and posted ledger journals for the same window.
4. Normalize identifiers, terminal states, timestamps and amounts without discarding the original source references.
5. Produce a deterministic, read-only report with matched calls and exceptions.
6. Quarantine affected call/account operations only under a documented incident policy; preserve evidence and audit the decision.
7. Have an authorized reviewer verify provider records, session transitions, tariff version and ledger journals independently.
8. Correct only through a separately approved, idempotent compensating workflow. Never edit or delete posted ledger entries, fabricate provider events, or automatically issue refunds/charges from this report.
9. Re-run reconciliation and retain the original report, reviewed decision and follow-up report.

## Concurrency, retention and access

- Claim provider events with a unique constraint on provider + provider account + provider event ID.
- Enforce a unique mapping for provider + provider account + provider call ID.
- Apply reservation, settlement and release in atomic database transactions with row locking or equivalent concurrency control.
- Use least-privilege read access for reconciliation; separate report generation from financial correction permissions.
- Audit every report run, export, exception review and corrective action.
- Retain only the minimum personal data required by the approved retention policy; encrypt provider exports and restrict access.
- Make report generation repeatable for the same source snapshot and code version.

## Production gates

Before this process can be considered live, CALLER still needs a dedicated production database, reviewed schema and grants/RLS, a provider-specific signature and event adapter, persistent idempotency, an implemented atomic wallet ledger, tariff approval, monitoring, backup/restore tests, and operational/legal approval. None of these prerequisites is created or activated by this document.

Do not connect this process to YSCMT's existing Student Portal, Revenue database or Paystack webhook.
