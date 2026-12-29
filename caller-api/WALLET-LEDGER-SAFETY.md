# Wallet ledger safety rules

Status: pure domain validation only. No database tables, payment provider, webhook, wallet balance or funds movement are implemented.

## Accounting model

- All amounts are integer NGN minor units (kobo).
- Every posted journal must have at least two entries and equal total debits and credits.
- Zero, negative, fractional, unsafe-integer, malformed-account and unsupported-currency entries are rejected.
- Posted ledger entries must be append-only. Corrections use compensating journals; never edit or delete posted entries.
- Every external payment event and internal financial command needs a stable idempotency key protected by a database uniqueness constraint.
- The database transaction must atomically claim the idempotency key, insert the complete journal, update any materialized balance and record the audit event.
- A duplicate event must return the original outcome and must not credit the wallet twice.
- A top-up is not spendable merely because the browser returns from checkout. Credit only after server-side verification of the provider's signed/verified settlement event and reconciliation.
- Provider fees, reversals, refunds and chargebacks require separately modelled journal entries and explicit account mappings.
- Never accept account IDs, amount, currency, payment status or wallet balance as authoritative from the client.

## Before live payments

1. Implement database constraints and atomic transactions in a dedicated CALLER database.
2. Integrate a provider using server-held credentials and verified webhook signatures.
3. Verify transaction reference, expected amount, NGN currency, recipient/business account and final settlement status with the provider.
4. Enforce webhook replay protection and idempotency in the database.
5. Reconcile provider settlements against the ledger and support refunds/chargebacks with compensating entries.
6. Test concurrent duplicate webhooks, partial failures, timeouts and database rollback.
7. Obtain explicit approval before creating the database, adding secrets, connecting a live payment account or enabling live top-ups.

The pure helper in `src/wallet/ledger.mjs` validates a proposed journal and builds a top-up journal object. It does not post it or move money.
