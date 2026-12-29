# Existing proposed SQL: static gap review

**Status: review only. The existing `proposed-schema.sql` is unchanged and has not been executed.**
**Scope:** inspect the current draft SQL against the accounting and identity/RLS design. This document is not a replacement migration.

## Blocking gaps

1. **Ledger account model is still wallet-only.** `caller_ledger_entries.wallet_account_id` points only to `caller_wallet_accounts`. There is no chart-of-accounts table, account class, account code, normal balance or provider-clearing/revenue/payable account. The current SQL therefore cannot implement the accounting design as written.

2. **Currency consistency is not enforced across the full relationship.** The journal, entry and wallet each carry NGN, but there is no composite foreign key or posting-time check proving that the entry currency equals both its journal currency and the referenced account currency. A future multi-currency design needs explicit currency-aware constraints; for NGN-only launch, the invariant should still be enforced.

3. **Account lifecycle is incomplete.** Wallet rows have no active/closed state, and there is no ledger-account state. The database cannot currently reject posting to a closed or disabled account.

4. **Payment-event uniqueness needs a lifecycle model.** `UNIQUE(provider, payment_reference)` permits only one event row per provider/reference. Provider lifecycle events may include settlement, reversal and refund events associated with the same payment reference. Model unique provider event IDs separately from payment intent/transaction identity and link lifecycle events to the original payment explicitly.

5. **Idempotency is not yet connected to financial posting.** The idempotency table has a unique scope/key and fingerprint, but no transaction function or constraints tying a successfully claimed key to exactly one payment event and one journal. A stored result reference alone is not sufficient to establish atomic posting.

6. **No trusted account identity mapping or database tenant isolation exists.** The draft has no issuer/subject mapping table, runtime/migration roles, grants or RLS. Do not add a policy based solely on a caller-settable custom GUC.

7. **Journal source uniqueness is too broad for some event models.** `UNIQUE(source_type, source_reference)` is a useful duplicate-posting guard, but the source-reference namespace and permitted compensating/reversal relationships must be explicit. Reversals must be distinct source events linked to an original journal, not a mutation of posted history.

8. **Audit metadata needs explicit privacy limits.** The JSON metadata column has no documented schema/size restrictions or prohibited-data rules. Never store access tokens, secrets, raw payment credentials, full identity documents or unnecessary personal data in audit metadata.

## Trigger review notes

- The deferred balance trigger checks posted journals for at least two lines and equal debit/credit totals. This is a useful draft invariant.
- The trigger does not currently prove account currency, account class, account lifecycle, wallet ownership or tenant compatibility.
- The immutability trigger is intended to prevent mutation after posting. Integration tests must cover draft-to-posted transition, direct entry insert into a posted journal, moving entries between journals, updates/deletes, and rollback.
- The SQL has not been run against PostgreSQL 18. Trigger behavior, concurrent posting and locking guarantees remain unverified.

## Required next design artifacts

Before writing a replacement SQL proposal:
1. Approve the conceptual chart-of-accounts and wallet sub-ledger relationship with a finance reviewer.
2. Define payment intent versus provider event versus refund/reversal event identities.
3. Define exact transaction boundaries for idempotency claim, journal posting and audit insertion.
4. Define issuer/subject mapping and a trusted server/database identity boundary compatible with the selected Neon pooling mode.
5. Define database owner/runtime roles and minimum grants.
6. Add PostgreSQL 18 integration tests, including concurrent duplicate events and concurrent refunds.

## Safety boundary

No SQL was applied. No database role, policy, table, index, trigger, secret or auth setting was created or modified. The existing proposal was not overwritten. No production or other YSCMT project was touched.
