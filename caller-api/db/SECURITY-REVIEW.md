# YSCMT CALLER database security review

**Status: design review only. No SQL in this document has been applied to Neon.**

Reviewed against the dedicated development project `YSCMT-CALLER-Development` and the current `proposed-schema.sql`. The existing schema file remains unchanged on this branch until a reviewed replacement migration and test plan are ready.

## Findings requiring resolution

### 1. Ledger account model is too narrow

The current `caller_ledger_entries.wallet_account_id` is mandatory and references only customer wallets. Double-entry accounting also needs platform-controlled accounts such as payment clearing, provider payable, call-service revenue, tax payable, refunds payable and operational expense. A customer wallet must not be used to represent those accounts.

**Required design:** introduce a chart-of-accounts table with an immutable account code, account class, currency and active status. Ledger entries should reference a ledger account; customer-wallet attribution should be optional and separately constrained. Enforce that a wallet-attributed entry belongs to the same currency and is compatible with the ledger account. Keep posted journals immutable and require compensating journals for corrections.

### 2. Journal balancing must include currency and account validity

The current deferred trigger totals debits and credits but does not independently prove that every line uses the journal currency or that the referenced account is enabled and of an allowed class. The schema currently hard-codes NGN; this is acceptable for the first product scope only if every write path validates it server-side and the database enforces it.

**Required design:** validate journal currency against every line and ledger account; reject empty, one-sided and unbalanced journals; prevent cross-currency posting; define permitted source types and account classes. Keep amount values as positive integer minor units and guard aggregate overflow.

### 3. Posted-row immutability and trigger behavior need executable tests

The current trigger functions are non-trivial, including deferred constraint triggers and UPDATE/DELETE behavior. They must be tested against PostgreSQL 18 for inserts, status transitions, moving lines between journals, deleting lines, changing posted headers, and concurrent transactions. A code review alone is insufficient.

**Required tests:** draft journal with valid lines posts; unbalanced journal fails at commit; one-line journal fails; line added to a posted journal fails; line changed or deleted from a posted journal fails; posted header mutation fails; a compensating journal succeeds; changing a line from a draft journal into a posted journal fails; two concurrent posting attempts cannot create duplicate source postings.

### 4. Tenant isolation is not yet designed

There is no authenticated subject mapping on `caller_accounts`, and no RLS policy or tested tenant boundary. Do not add a simplistic policy based only on a freely settable custom PostgreSQL setting and assume it protects data. With a shared database role, a compromised query path may be able to set that value itself.

**Required design before RLS:** document the exact connection and pooling model, trusted identity propagation, transaction boundaries, role ownership, and whether users can execute arbitrary SQL. Use a non-owner runtime role without BYPASSRLS; keep schema ownership and migrations in a separate role. Set verified identity transaction-locally only through a trusted server path, and test that pooled connections cannot leak identity between requests. Evaluate whether a database-enforced identity mechanism is possible with the chosen Neon Auth integration.

### 5. Database roles and grants are absent

No runtime/migration role grants are included. Do not run the schema using an application owner or superuser in production.

**Required design:** separate migration owner from runtime role; revoke default public privileges; grant only required table/sequence/function operations; restrict SECURITY DEFINER functions (if any) with a fixed safe search_path; prohibit runtime DDL and ownership changes; verify grants with catalog queries and negative tests.

### 6. Payment-event trust and ledger linkage need a durable transaction

A payment-event row must not itself credit a wallet. A trusted provider adapter must verify the exact raw-body signature, timestamp/replay window, merchant account and provider-side transaction details. The verified event, idempotency claim, payment record, journal and wallet credit must be committed atomically, with unique constraints on provider event ID and payment reference. Refunds and reversals require separate compensating journals and concurrency-safe cumulative limits.

### 7. Audit metadata and privacy

The audit table currently accepts arbitrary JSON metadata. It needs a documented allowlist and size limit. Never store bearer tokens, signing secrets, full payment credentials, full destination phone numbers, identity documents or raw provider payloads in general audit metadata. Define retention and access rules before collecting personal data.

## Proposed safe sequence

1. Keep the current SQL as a design artifact; do not execute it.
2. Agree the account chart, wallet attribution and source-to-journal mapping.
3. Design role ownership, RLS and identity propagation together—not independently.
4. Produce a versioned replacement migration and explicit rollback plan.
5. Run static SQL checks, then execute only in the dedicated CALLER development database after separate approval.
6. Run PostgreSQL 18 integration tests, permission-negative tests and concurrency tests.
7. Review test evidence and migration diff before any production discussion.

## Explicit non-actions

- No SQL has been run.
- No Neon project, branch, role, credential or setting has been changed.
- Student Portal and Revenue databases are out of scope.
- No production deployment or live financial operation is authorized by this review.
