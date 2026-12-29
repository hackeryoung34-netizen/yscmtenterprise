# YSCMT CALLER schema v2 — implementation blueprint

**Status: design-only. No SQL in this document has been executed. No Neon resources, credentials, authentication settings, production routes, or live provider integrations have been changed.**

This blueprint defines the next schema iteration without replacing `caller-api/db/proposed-schema.sql`. The existing SQL remains preserved as an earlier proposal. A future versioned migration must be reviewed and tested separately before anyone applies it.

## 1. Design decisions

1. **Separate wallet identity from the general ledger.** A customer wallet is a customer-facing sub-ledger view. Journal lines post to general-ledger accounts; a wallet ID is optional attribution on a line, never a substitute for the GL account.
2. **Use immutable posted journals.** Corrections are new compensating journals linked to the original. Never edit or delete posted financial history.
3. **Separate provider transactions from provider events.** One payment transaction may have multiple lifecycle events (authorization, capture/settlement, refund, reversal, dispute). Deduplicate each provider event by its provider-scoped event ID; do not impose one-event-per-payment-reference.
4. **Make idempotency part of the posting transaction.** The idempotency claim, financial event, journal, and stored result must commit or roll back together.
5. **Enforce invariants at the database boundary.** Application validation is useful but is not a replacement for constraints, row locks, trusted posting procedures, and restricted database privileges.
6. **Treat identity as verified only at the server boundary.** A client-supplied account ID, role, header, or custom session variable is not proof of identity. The API must validate the configured identity provider's token and map the verified issuer + subject to an internal account.
7. **Do not claim RLS is secure until its trust path is proven.** A custom PostgreSQL setting that an untrusted runtime role can set is not, by itself, a secure tenant boundary. The final design must document how a trusted transaction identity reaches PostgreSQL under connection pooling, or enforce access through narrowly scoped database procedures.

## 2. Proposed entities and relationships

### Identity and customer domain

- `caller_accounts`: internal customer/account record and lifecycle state.
- `caller_auth_identities`: unique pair of normalized issuer and subject, mapped to one internal account. Store no bearer token or provider secret here.
- `caller_wallet_accounts`: customer wallet identity, owner account, currency, lifecycle state, and the linked customer-wallet liability GL account.
- Optional account profile / verification records should contain only fields needed for a documented product or compliance purpose.

Identity uniqueness must be on **(issuer, subject)**, not email alone. Email may change and must not be used as the immutable identity key.

### General ledger

- `caller_ledger_accounts`: chart of accounts with immutable code, class (asset, liability, equity, revenue, expense), currency, normal balance, and active/closed state.
- `caller_ledger_journals`: journal header with currency, source type, source ID, posting state, timestamps, and optional `reversal_of_journal_id`.
- `caller_ledger_entries`: positive integer minor-unit amount, debit/credit direction, journal ID, GL account ID, currency, and optional wallet attribution.
- `caller_wallet_accounts` links to exactly one compatible customer-wallet liability account. The linked GL account must not be shared across customers.
- A journal source key must identify the **business operation**, not just a payment reference. Provider lifecycle events have their own IDs and may produce separate operations.

For a single-currency first release, all accounts and journals are NGN. Keep currency columns and composite foreign keys so later currency support cannot silently mix currencies.

### Payments and provider events

Use separate records for:
- **Payment transaction:** internal payment intent/capture lifecycle and expected merchant, amount, currency, and customer.
- **Provider event:** immutable raw-event receipt metadata, provider event ID, provider transaction reference, event type, received time, signature-verification result, and normalized processing state.
- **Refund operation:** amount, original captured transaction, provider refund reference, state, and linked journal when posted.

Uniqueness should normally be:
- `(provider, provider_event_id)` for webhook/event deduplication.
- A separately defined merchant-scoped provider transaction reference for a payment transaction.
- A unique internal operation ID for each capture/refund/reversal posting.

Do not use `UNIQUE(provider, payment_reference)` on the event table: that prevents legitimate multiple lifecycle events for one payment.

Raw webhook bodies should be retained only if required for dispute/audit handling, encrypted or access-restricted, size-limited, and subject to a documented retention period. Never store authorization headers, signatures as reusable secrets, card data, or unnecessary personal data in audit metadata.

## 3. Atomic posting and idempotency protocol

A future posting procedure / service transaction must:

1. Verify the identity-provider token at the API boundary and resolve the verified issuer + subject to an internal account.
2. Verify the provider callback using the provider's documented signature algorithm against the exact raw request bytes. Apply timestamp tolerance and replay protection.
3. Where supported, retrieve the transaction from the provider API and compare merchant, amount, currency, status, and reference. A client redirect is never settlement proof.
4. Start a database transaction and claim `(operation_scope, idempotency_key)` under a unique constraint, storing a canonical request fingerprint.
5. If the key already exists, return the stored result only when the fingerprint matches; otherwise reject the request as an idempotency conflict.
6. Lock affected wallet and ledger-account rows in a deterministic order. Re-check account status, ownership, currency, available balance, and cumulative refund limits under those locks.
7. Insert the immutable provider/business event and draft journal with all entries. Verify account compatibility, wallet attribution, currency, minimum line count, and balanced totals.
8. Mark the journal posted, store the result IDs in the idempotency record, and append a privacy-minimized audit event in the same transaction.
9. Commit before returning success. Any error must roll back the entire posting operation.

A unique constraint handles duplicate claims; it does not alone implement correct retry behavior. Concurrent requests must wait for/observe the winning transaction and then read its committed result. Lock ordering and deadlock retry policy must be explicit.

## 4. Journal invariants

At commit time, a posted journal must satisfy all of the following:

- At least two entries.
- Debit total equals credit total.
- Every entry currency equals the journal currency and referenced GL account currency.
- Every GL account is active and eligible for the entry at posting time.
- Wallet attribution, when present, belongs to the authenticated customer and matches the linked wallet-liability account.
- A customer wallet's liability account is not shared with another customer wallet.
- A source business operation can be posted at most once.
- Reversal journals reference an existing posted journal, use the same currency, and cannot reverse more than the remaining unreversed amount.
- Posted journal headers and entries are append-only.
- Runtime roles cannot bypass triggers, alter schema, disable constraints, or write directly around the approved posting path.

A deferred trigger may validate balance at transaction commit, but cross-row currency, ownership, account state, and reversal limits need carefully designed locking and database enforcement. Do not assume a simple row-level CHECK can enforce these relationships.

## 5. Wallet balance and reservation model

- Store amounts as positive integer minor units (kobo); do not use floating point.
- Derive authoritative balance from posted ledger entries. If a balance projection is introduced for performance, update it in the same transaction and provide a reconciliation query against the ledger.
- Define available balance explicitly: posted wallet liability less active reservations, pending debits, and other holds according to product policy.
- Reservation creation, expiry, release, and consumption must each be idempotent, journaled, and safe under concurrent requests.
- Lock the wallet (or a dedicated balance-control row) before checking and consuming available funds.
- Never trust a balance supplied by the browser or a stale cached UI value.

## 6. Database roles, RLS, and connection pooling

The migration design must distinguish:
- **Owner/migration role:** schema ownership and controlled migrations; never used by the application at runtime.
- **Runtime API role:** least privilege, no DDL, no superuser, no ability to disable triggers or change RLS.
- **Webhook worker role:** only the event-ingestion and processing permissions it needs.
- **Read/reporting role:** read-only access to approved views; no direct access to secrets or unnecessary PII.

Before enabling RLS, document and test the trusted identity propagation mechanism with the actual pool mode. Do not rely on a caller-settable `SET app.user_id` / custom GUC as the sole security control. If the chosen architecture cannot prove a trusted DB identity, use narrowly scoped SECURITY DEFINER procedures with fixed search_path, strict input validation, explicit ownership checks, and EXECUTE-only grants; review these procedures for privilege escalation.

Default-deny policies should cover every tenant-owned table. Tests must include attempts to change tenant/account IDs, use another user's wallet ID, set arbitrary session variables, reuse a pooled connection after another user, and invoke procedures with forged identifiers.

## 7. Required PostgreSQL 18 verification

A disposable, isolated PostgreSQL 18 database is required before any migration approval. The test suite must cover:

- Fresh install and repeatable migration behavior.
- Valid balanced top-up, reservation, settlement, fee, refund, and reversal postings.
- Rejection of unbalanced or one-line journals.
- Rejection of currency mismatch across journal, entry, GL account, and wallet.
- Rejection of closed/ineligible GL accounts and cross-customer wallet attribution.
- Multiple provider lifecycle events for one payment reference.
- Duplicate provider event delivery and duplicate business-operation posting.
- Same idempotency key + same fingerprint returns one result; same key + different fingerprint is rejected.
- Concurrent wallet reservations that together exceed available balance.
- Concurrent partial refunds that would exceed the captured amount.
- Reversal limits under concurrent requests.
- Transaction rollback at each posting stage.
- Posted journal and entry UPDATE/DELETE attempts.
- Runtime role cannot bypass constraints, triggers, or RLS.
- RLS isolation under connection pooling and forged session context.
- Ledger totals reconcile with any balance projection.
- Backup/restore and migration rollback rehearsal.

A test matrix is a plan, not evidence of passing tests. Record the PostgreSQL version, commands, test output, and database reset procedure before describing any test as passed.

## 8. Decisions still requiring product / finance approval

Before turning this blueprint into executable SQL, YSCMT must decide:
- Whether wallet funding is only NGN and which payment provider(s) are in scope.
- Whether call reservations expire, and how unused amounts are released.
- Pricing, provider cost allocation, taxes, fees, and revenue recognition.
- Whether refunds are full-only or partial, and the support/approval workflow.
- Dispute and chargeback treatment.
- Account verification requirements and any retention obligations.
- Whether wallet balances can ever be transferred or withdrawn. This blueprint does not enable either capability.

A qualified finance reviewer should approve the chart of accounts and accounting treatment. Provider-specific signature and transaction-verification behavior must be checked against the current provider documentation before implementation.

## 9. Explicit safety boundary

This file is a review artifact only. It does not authorize:
- Running SQL on `YSCMT-CALLER-Development` or any other database.
- Creating or changing Neon Auth, Better Auth, OAuth providers, secrets, connection strings, roles, grants, or RLS policies.
- Changing the main website, Student Portal, Revenue system, production deployment, or payment configuration.
- Enabling live calling, wallet funding, refunds, withdrawals, or payouts.
- Merging this draft pull request.

Keep the earlier schema and all existing files intact until a separately reviewed migration is approved.
