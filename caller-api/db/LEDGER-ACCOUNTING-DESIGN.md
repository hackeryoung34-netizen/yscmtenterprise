# YSCMT CALLER ledger accounting design

**Status: proposed design only. This is not a migration and has not been applied to Neon.**

## Purpose

Define a balanced, auditable accounting model for a NGN-first calling product. The ledger is the source of truth for wallet value and financial movements. A displayed wallet balance must be derived from posted ledger entries or a separately maintained balance projection that is transactionally consistent with them.

## Core model

Use a chart of accounts separate from customer wallet identity.

Each ledger account should have:
- Immutable internal ID and unique account code.
- Account class: asset, liability, equity, revenue or expense.
- Currency, initially NGN only.
- Active/closed state and creation metadata.
- Optional owner/customer reference only where the account is a customer sub-ledger.
- Explicit rules for whether a customer wallet can be linked to it.

A journal has a unique source type/reference, currency, status, creation time and posted time. Entries reference ledger accounts, not only customer wallets. An optional customer-wallet reference can identify whose sub-ledger is affected, but it must not replace the ledger account reference.

## Initial account classes to review

These are conceptual examples, not approved account IDs or a final chart:
- Customer wallet liability — funds owed to a customer.
- Payment processor clearing — amounts confirmed by the payment provider but not yet settled to the bank.
- Bank/cash settlement — actual funds received by the business.
- Provider payable — amounts owed to the voice carrier.
- Calling service revenue — earned service fees.
- Tax payable — taxes collected and owed to an authority.
- Refund payable / customer refund clearing — approved refunds pending or completed.
- Operational expense — recognized operating costs.

The accountant or qualified finance reviewer must approve account codes, normal balances, revenue recognition and tax treatment before live use.

## Example posting patterns (conceptual only)

### Customer top-up confirmed by provider
- Debit payment processor clearing.
- Credit customer wallet liability.

Do not credit a wallet merely because a client redirect or unverified webhook says payment succeeded.

### Call reservation
- Debit customer wallet liability.
- Credit call-reservation liability (funds reserved but not yet earned).

### Call completed and reconciled
- Debit call-reservation liability for the consumed amount.
- Credit provider payable for carrier cost.
- Credit calling service revenue for the earned fee.
- Credit tax payable where applicable.
- Return any unused reservation through a separate balanced release posting.

Actual journal lines must balance and match an approved pricing/tax model. This example does not decide YSCMT's accounting policy.

### Refund / reversal
- Create a new compensating journal linked to the original journal and provider reference.
- Never edit or delete posted history.
- Prevent cumulative refunds from exceeding the captured/settled amount under concurrent requests.

## Posting transaction requirements

The server must perform the following in one database transaction:
1. Validate the authenticated account and resource ownership.
2. Claim a scoped idempotency key with a unique constraint and request fingerprint.
3. Lock the relevant wallet/account rows in a deterministic order.
4. Re-check available balance and account status under the lock.
5. Insert the draft journal and all lines.
6. Validate account currency, account class, active status, journal currency and balanced totals.
7. Post the journal and update any balance projection atomically.
8. Store the idempotent result and audit event.
9. Commit before returning success.

A retry with the same key and same fingerprint returns the original result. The same key with a different fingerprint must be rejected. A transaction failure must leave no partial reservation, wallet credit or posted journal.

## Balance and concurrency rules

- Store money as positive integer minor units (kobo); never use floating point.
- Reject zero, negative, decimal and unsafe values.
- Use PostgreSQL row locks or an equivalent serializable/optimistic strategy with retry handling.
- Never trust a balance supplied by the client.
- Do not calculate spendable balance from cached UI state.
- Define treatment of pending reservations, expired reservations, disputes and provider chargebacks.
- Make all financial writes idempotent and reconcile internal postings to provider statements.

## Database invariants

The final schema should enforce:
- Every posted journal has at least two entries.
- Debit total equals credit total for the same currency.
- Each entry currency equals its journal and account currency.
- Every entry references an active, compatible ledger account at posting time.
- Posted journal headers and entries are immutable.
- A source event can create no more than one financial posting.
- Customer wallet attribution cannot cross account ownership.
- Runtime application roles cannot disable triggers or bypass posting rules.

## Required tests before migration approval

Add PostgreSQL 18 integration tests for all invariants in `POSTGRES-TEST-MATRIX.md`, plus:
- Valid top-up journal with clearing and wallet liability accounts.
- Valid reservation and settlement with provider payable and revenue accounts.
- Invalid posting to inactive account.
- Invalid account/currency mismatch.
- Attempted duplicate posting from repeated provider event.
- Same idempotency key with a different request fingerprint.
- Concurrent reservations against a wallet with insufficient combined funds.
- Concurrent partial refunds that would otherwise exceed the captured amount.
- Rollback after failure at each stage of the posting transaction.
- Balance projection matches immutable ledger totals after every committed operation.

## Explicit exclusions

This design does not authorize payment processing, wallet funding, money transfer, cash-out, live calls, provider selection, tax treatment or production deployment. Those require separate review and explicit approval.
