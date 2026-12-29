# YSCMT CALLER proposed schema review findings

**Review status: blocking issues identified. The current SQL proposal is not approved for execution.**
**Scope:** static review of `caller-api/db/proposed-schema.sql` and the accompanying domain modules on `security/caller-backend-hardening`. No database was contacted or changed.

## Blocking findings

### 1. Ledger accounts are not modeled independently from customer wallets

The current `caller_ledger_entries.wallet_account_id` foreign key requires every journal line to reference a customer wallet. That cannot correctly represent processor clearing, bank/cash, provider payable, revenue, tax payable or other platform control accounts.

**Required design correction:** introduce a chart-of-accounts table with account code, account class, currency, status and controlled ownership metadata. Ledger entries should reference a ledger account. Customer-wallet attribution should be a separate nullable/required field governed by the entry type and tenant constraints.

### 2. Cross-table currency consistency is not enforced

The schema independently checks NGN on journal, entry and wallet rows, but it does not establish a database constraint that an entry's currency equals its journal and referenced ledger account. The current single-currency check reduces exposure today but is not a substitute for relational integrity.

**Required design correction:** use composite unique keys and foreign keys or a carefully reviewed posting function/trigger to enforce matching currency at posting time. Keep the NGN-only business rule explicit until multi-currency is deliberately approved.

### 3. Account status and ownership are not checked by the posting boundary

A wallet row references an owner account, but the proposed ledger structure has no general ledger account state or platform/customer account class. The SQL does not prevent posting against a suspended owner or inactive account.

**Required design correction:** validate account state and permitted account class inside the same transaction that posts the journal. Enforce wallet ownership and tenant attribution with relational constraints and RLS; application checks alone are insufficient.

### 4. Idempotency storage does not implement replay semantics

The unique key on (scope, idempotency_key) prevents duplicate rows, but the SQL does not implement atomic claim/replay behavior, compare request fingerprints, or link the stored result to the committed financial journal. The table alone does not make payment processing idempotent.

**Required design correction:** define a transaction-safe claim operation. A repeated key with the same fingerprint must return the original durable result; a repeated key with a different fingerprint must be rejected. The idempotency record, provider event, journal and result reference must commit atomically.

### 5. Payment events are not durably linked to their financial posting

The payment event table has uniqueness constraints but no explicit foreign key or unique journal linkage. It cannot prove that one verified provider event caused exactly one journal or that a reversal/refund has been reconciled to the original settlement.

**Required design correction:** model provider event lifecycle and a durable relation to the resulting journal(s), with unique constraints for each financial effect. Design refund and reversal relationships explicitly.

### 6. RLS, grants and trusted database identity are absent

The SQL proposal intentionally omits RLS and role grants. No safe tenant isolation can be claimed from this file.

**Required design correction:** settle the trusted identity and pooling model in `AUTH-IDENTITY-RLS-DESIGN.md`, then implement least-privilege roles, forced RLS where appropriate, and negative cross-tenant tests. Do not rely on a freely settable custom GUC as proof of identity.

## Additional review items

- The current account ID model conflates authentication subject and internal account ID unless a separate mapping is introduced.
- `caller_payment_events` currently permits only a narrow status set and a unique provider/payment reference. Confirm provider event semantics, partial captures, multiple event types, reversals and retries before fixing these constraints.
- Audit `metadata jsonb` has no allowlist or redaction boundary. Define an event-specific schema and explicitly prohibit tokens, secrets, signatures, full payment payloads and unnecessary personal data.
- Define whether a draft journal can be deleted, how abandoned drafts are cleaned up, and how posted journal corrections are represented.
- The deferred balance trigger should be validated with PostgreSQL 18 integration tests for multi-row insert/update/delete, deferred execution, rollback and concurrent posting.
- The current unit-level journal validator only supports NGN and account ID strings. It does not replace server-side account lookup, DB locking or database constraints.
- Payment and voice event normalizers accept boolean trust assertions. They must remain behind a trusted server adapter that verifies exact raw-body signatures, provider account identity and provider-side transaction details. Client code must never set these booleans.

## Recommended implementation order

1. Approve the chart-of-accounts and wallet attribution model with finance/accounting review.
2. Define payment event-to-journal and refund/reversal relationships.
3. Define trusted identity mapping, runtime roles, connection pooling and RLS threat model.
4. Revise the SQL proposal in a new versioned file; preserve the current proposal for comparison.
5. Add PostgreSQL 18 migration tests, negative role/RLS tests, idempotency/replay tests and concurrency tests.
6. Review migration and rollback plan.
7. Only after a separate explicit approval, apply to the dedicated CALLER development database and verify the project identity before running any SQL.

## Safety conclusion

Do not execute the current `proposed-schema.sql`. It is a preliminary scaffold and has material accounting and tenant-isolation gaps. No source code, schema, credentials, Neon settings or production resources were changed during this review.
