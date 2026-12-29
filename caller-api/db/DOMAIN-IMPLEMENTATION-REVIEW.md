# YSCMT CALLER domain implementation review

**Status: static review only. No source files were changed. No tests are claimed as executed by this review.**
**Reviewed ref:** `security/caller-backend-hardening`
**Scope:** current pure domain modules under `caller-api/src`, their unit-test boundary, and the design documents in this branch.

## Findings that must be resolved before backend wiring

### 1. Authentication subject is currently treated as the internal account ID
`src/auth/authorization.mjs` requires `account.id === identity.userId`. `src/auth/neon-token.mjs` returns the JWT `sub` as `userId`. This is safe only if the chosen identity provider guarantees that subject is the same immutable identifier used for CALLER accounts. The current identity design correctly calls for an explicit issuer+subject mapping. Do not connect real users until that mapping and account-linking lifecycle are implemented and tested.

### 2. Role authorization is a pure helper, not a trusted role lookup
`authorizeRole` reads `account.role` from its argument. The helper cannot prove that the supplied account object came from a trusted database query or that its role has not been stale/cached. A future request handler must load role and status from a trusted server-side source on each privileged action (or use a deliberately invalidated authorization cache), and must never pass client-supplied account objects.

### 3. Payment settlement relies on an asserted trust boolean
`src/payments/settlement.mjs` requires `verifiedByProvider === true`. This helper checks the normalized event fields, reference, merchant, currency and amount, but it does not verify an HTTP signature, fetch a provider transaction, or persist an event. The boolean is only an assertion at this layer. Only a server-owned adapter may call it after raw-body signature verification, replay protection and provider-side transaction lookup. Browser redirects and client JSON must never set the flag.

### 4. Ledger validation does not resolve real account state
`src/wallet/ledger.mjs` checks account ID syntax, directions, integer minor units and debit/credit equality. It does not load account records, validate account class/status/tenant/currency, lock balances or persist a journal. `buildSettledTopUpJournal` accepts account identifiers from trusted server configuration, but this does not establish that the configured accounts are valid or active in the database.

### 5. Refund calculation is not concurrency protection
`calculateRefundableMinor` calculates a pure difference from supplied totals. The source comment correctly assigns persistence, locking and concurrent-refund protection to the database. Do not expose this helper as the final refund authorization or use it without a transactional lock/constraint.

### 6. Reconciliation is read-only and reference-oriented
`reconcileSettlements` validates normalized records and compares counts/amounts by payment reference. It does not authenticate provider exports, enforce provider identity, check currency conversion, or repair exceptions. Its output is a review report, not permission to post, reverse or refund funds.

### 7. Unit tests cannot establish PostgreSQL guarantees
The current Node test suite can validate pure helper behavior. It cannot establish trigger correctness, deferred constraint behavior, role grants, forced RLS, connection-pool isolation, row-lock concurrency, transaction rollback or durable idempotency. Those require PostgreSQL 18 integration tests against a disposable isolated database, with explicit runtime and migration roles.

## Required implementation sequence

1. Define and implement issuer+subject to internal-account mapping.
2. Define a server-only request boundary that loads trusted account state and roles.
3. Implement the provider adapter with raw-body signature checks, timestamp/replay controls, provider-side lookup and merchant identity verification.
4. Implement transactional persistence for idempotency claim, provider event, journal, entries and audit record.
5. Replace wallet-only ledger references with the reviewed chart-of-accounts model in a new versioned SQL proposal; preserve `proposed-schema.sql`.
6. Add PostgreSQL 18 integration tests for ledger constraints, idempotency, refunds, RLS, grants, pooling and rollback.
7. Run existing Node tests and new database tests in CI; report actual command output and environment.
8. Obtain separate approval before applying any SQL to the dedicated CALLER development Neon project. Production remains out of scope.

## Safety boundary

- No source code, existing SQL, auth settings, credentials, Neon resources or production deployments were changed during this static review.
- No payment, wallet transfer, cash-out, provider webhook or live-call capability is enabled by this document.
- This document does not authorize SQL execution, secrets creation, authentication activation, merge or deployment.
