# Payment settlement and refund policy

Status: provider-neutral domain rules only. No Paystack or other provider is connected, no webhook endpoint exists, and no payment is accepted or credited.

## Settlement acceptance

A payment may be considered for wallet credit only after a trusted server-side adapter has:
1. Verified the provider webhook signature using the provider's documented raw-body/signature process.
2. Retrieved or independently verified the transaction with the provider API.
3. Confirmed final successful/settled status, exact expected reference, amount in kobo, NGN currency and the correct YSCMT merchant account.
4. Applied replay protection and database-backed uniqueness to the provider event ID and payment reference.

`validateSettledPayment` accepts only a normalized adapter result explicitly marked `verifiedByProvider: true`. That flag is an internal trust boundary, not a field the client may set. The function does not itself verify signatures or contact a provider.

## Idempotency and atomicity

- Enforce unique constraints for provider + event ID, provider + payment reference, and the internal idempotency key where appropriate.
- In one database transaction, claim the event, record the verified settlement, post the balanced ledger journal, update any cached balance and write an audit record.
- On a duplicate, return the original recorded outcome; never post another credit.
- If any step fails, roll back the entire transaction. Reconcile provider settlements to recover from delivery gaps.
- Use row locks or serializable/appropriately isolated transactions to prevent concurrent duplicate processing.

## Refunds and reversals

- Derive settled and already-refunded totals from trusted ledger entries, not client values.
- Never refund more than the remaining settled amount.
- Record refunds as compensating ledger journals; never delete or rewrite the original top-up.
- Make each refund command and provider refund reference idempotent.
- Handle chargebacks, reversals and provider fees as distinct audited financial events.

## Production boundary

The helpers in `src/payments/settlement.mjs` validate normalized data and calculate a refundable remainder only. They do not verify signatures, call a payment API, persist events, lock balances, post journals or transfer money. These require a dedicated CALLER backend/database and provider-specific integration. Do not connect or modify YSCMT's existing Paystack webhook or Revenue systems.
