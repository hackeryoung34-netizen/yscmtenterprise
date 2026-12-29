# YSCMT CALLER schema v2 review and migration checklist

**Status: review checklist only. No executable migration is included or approved.**

Use this checklist when converting `PROPOSED-SCHEMA-V2-BLUEPRINT.md` into a versioned PostgreSQL migration. The existing `proposed-schema.sql` must remain unchanged as historical design material until a separately approved migration replaces it.

## A. Scope and isolation

- [ ] Confirm repository and branch are `hackeryoung34-netizen/yscmtenterprise` and `security/caller-backend-hardening`.
- [ ] Confirm the target is the dedicated CALLER development project only.
- [ ] Confirm no Student Portal, Revenue, or production database URL is present in test environment variables.
- [ ] Use a disposable PostgreSQL 18 instance for initial migration tests; do not use the persistent Neon development branch as a scratch database.
- [ ] Record the exact PostgreSQL version, extensions, locale, timezone, and migration checksum.
- [ ] Keep credentials out of repository files, test output, and screenshots.

## B. Relational model review

- [ ] Define primary keys and stable external identifiers for every table.
- [ ] Define issuer + subject identity mapping and enforce uniqueness on the normalized pair.
- [ ] Ensure email is not treated as an immutable identity key.
- [ ] Define wallet ownership and lifecycle states.
- [ ] Define the chart of accounts, including class, code, currency, normal balance, and lifecycle state.
- [ ] Ensure each customer wallet maps to a dedicated customer-wallet liability account.
- [ ] Ensure journal entries reference GL accounts; wallet attribution is optional metadata with ownership constraints.
- [ ] Use composite foreign keys or equivalent constraints to enforce currency consistency.
- [ ] Define deletion behavior explicitly; financial and identity history must not cascade-delete.
- [ ] Add indexes for actual query patterns and foreign-key lookups; avoid speculative indexes.

## C. Payment lifecycle and webhook trust

- [ ] Separate internal payment transactions from individual provider events.
- [ ] Deduplicate provider events using provider + provider event ID.
- [ ] Allow multiple legitimate lifecycle events for one payment transaction/reference.
- [ ] Define provider transaction-reference uniqueness at the correct merchant/account scope.
- [ ] Store only normalized verification metadata required for audit.
- [ ] Verify provider signatures against exact raw request bytes in the server adapter, not in browser code.
- [ ] Apply timestamp tolerance, replay protection, and provider transaction lookup where supported.
- [ ] Compare merchant, amount, currency, transaction reference, and final provider status.
- [ ] Reject redirects and client-supplied success flags as proof of settlement.
- [ ] Define refund/capture/reversal event ordering and handling of late or out-of-order events.

## D. Ledger correctness and concurrency

- [ ] Use positive integer minor units and explicit currency.
- [ ] Enforce at least two lines and equal debit/credit totals per posted journal.
- [ ] Validate journal, entry, GL-account, and wallet currencies together.
- [ ] Validate GL-account class, status, and eligibility during posting.
- [ ] Lock affected wallets/accounts in a deterministic order before checking balances.
- [ ] Define available-balance calculation including holds and active reservations.
- [ ] Enforce cumulative refund limits under concurrent requests.
- [ ] Link reversal journals to original posted journals and cap reversals at the unreversed amount.
- [ ] Make posted journals and entries immutable.
- [ ] Ensure source-operation uniqueness prevents duplicate financial posting without blocking valid lifecycle events.
- [ ] Keep any balance projection transactionally consistent and provide a ledger reconciliation query.

## E. Idempotency

- [ ] Scope keys by operation type and appropriate customer/merchant context.
- [ ] Store a canonical request fingerprint.
- [ ] Reject reuse of the same key with a different fingerprint.
- [ ] Store operation result IDs in the same transaction as the journal/event.
- [ ] Define behavior for simultaneous first-time requests using the same key.
- [ ] Ensure a failed transaction leaves no partial event, journal, wallet update, or success result.
- [ ] Define retention/expiry rules that do not permit a delayed provider retry to create a second posting.

## F. Database security

- [ ] Separate migration owner, runtime API, webhook worker, and read-only/reporting roles.
- [ ] Ensure runtime roles do not own tables, functions, or schemas.
- [ ] Revoke unnecessary PUBLIC privileges and review default privileges.
- [ ] Ensure runtime roles cannot disable triggers, bypass constraints, or change RLS.
- [ ] Set and verify a safe search_path for privileged functions.
- [ ] Review every SECURITY DEFINER function for privilege escalation and unsafe dynamic SQL.
- [ ] Do not treat caller-settable custom GUC values as trusted identity.
- [ ] Document the verified identity propagation model under the actual connection-pool mode.
- [ ] Enable default-deny RLS on all tenant-owned tables only after the trusted identity path is proven.
- [ ] Test pooled-connection reuse, forged identity context, missing context, and cross-tenant identifiers.

## G. Audit, privacy, and operations

- [ ] Define permitted audit metadata fields and reject secrets/tokens/signatures.
- [ ] Define PII minimization, retention, deletion exceptions, and access policy.
- [ ] Ensure audit events cannot be edited by the ordinary runtime role.
- [ ] Define backup frequency, retention, restore procedure, and recovery objectives.
- [ ] Rehearse restore into a separate isolated environment.
- [ ] Define monitoring for failed webhooks, duplicate events, ledger imbalance, reconciliation drift, and repeated authorization failures.
- [ ] Ensure logs redact credentials and sensitive customer data.

## H. Required test evidence

- [ ] Fresh database migration succeeds on PostgreSQL 18.
- [ ] Migration is repeatable according to the migration runner's documented behavior.
- [ ] Constraints and deferred triggers are exercised in real transactions.
- [ ] Positive and negative RLS tests pass under the runtime role.
- [ ] Role escalation and direct-write bypass attempts are denied.
- [ ] Provider event duplicate and out-of-order tests pass.
- [ ] Idempotency collision and retry tests pass.
- [ ] Concurrency tests cover reservations, refunds, and reversals.
- [ ] Rollback tests prove no partial financial effects.
- [ ] Ledger-to-projection reconciliation passes.
- [ ] Backup restore evidence is recorded.
- [ ] All test logs are reviewed for leaked secrets/PII.

## I. Approval gates

Do not apply a migration to the persistent Neon CALLER development database until:
1. The SQL is reviewed against this checklist.
2. The PostgreSQL 18 integration suite has passed in a disposable database.
3. A migration checksum and rollback plan are recorded.
4. Product and finance decisions (pricing, fees, tax, refunds, reservation expiry, and account codes) are approved.
5. The user explicitly authorizes the specific Neon development migration.

Do not merge the draft PR, deploy, configure live credentials/authentication, or enable calling/payment features as part of this checklist. Those actions require separate explicit authorization.
