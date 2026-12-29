# CALLER pricing, tariff transparency and refund policy

Status: pre-launch policy design. No customer tariff is approved or published, no live wallet exists, and no payment or refund is currently processed by CALLER. This document does not set a price or authorize a launch.

## 1. Pricing approval gate

Do not advertise or charge a per-minute price until YSCMT has documented and approved the actual cost and legal basis for the selected route. The cost review must include, as applicable:

- The provider's contracted destination and route rate, including mobile/fixed-network differences.
- Provider platform, SDK, number rental, connection, minimum-duration and billing-increment fees.
- Foreign-exchange rate, conversion spread and settlement currency where costs are not in NGN.
- Applicable VAT, withholding, telecom levies, duties and other taxes, confirmed by qualified advisers.
- Payment processor charges, refunds, chargebacks, fraud losses and operational costs.
- Any carrier, reseller or regulatory requirements and the permitted customer-facing service model.

Public list prices are not a substitute for a written, route-specific commercial quote. A target price such as ₦13.75 per minute is not confirmed feasible and must not be represented as an available or guaranteed tariff. If the verified cost model cannot support a transparent, sustainable price, do not enable that route.

## 2. Quote requirements

Before a user confirms a chargeable call, the server must create a quote that is:

- Bound to the authenticated account, destination, route and currency.
- Generated using a server-controlled, approved tariff version; never calculated from a client-supplied rate.
- Time-stamped, uniquely identified and short-lived, with an explicit expiry.
- Clear about the per-minute or per-increment rate, billing increment, connection fee, taxes and any other mandatory charge.
- Clear about the maximum amount to be reserved and the call's maximum permitted spend.
- Revalidated by the server at call confirmation; an expired or changed quote must be shown again for acceptance.

The interface must display the total possible charge or maximum reservation before confirmation. It must not hide mandatory fees behind a later screen. A quote alone neither reserves funds nor starts a call. Once accepted and successfully reserved, the applicable tariff version and quoted maximum must remain attached to that call; do not silently reprice an active call.

## 3. Billing and rounding

- Store NGN amounts as integer kobo. Never use floating-point arithmetic for money.
- Calculate final charges on the server using authenticated provider call-detail records and the tariff version accepted for that call.
- Preserve provider-reported connected duration and billable duration separately. Apply the billing field and increments approved in the provider contract and customer terms.
- Explain any minimum charge, connection fee and rounding rule before acceptance.
- Do not treat the current helper's round-up-to-a-started-minute behavior as an approved commercial policy. It remains subject to provider evidence, legal review and explicit business approval.
- The final charge must never exceed the accepted reservation. Release the unused reservation exactly once through an idempotent, auditable transaction.
- Do not charge for failed, unanswered or unconnected calls unless a clearly disclosed, legally reviewed fee is supported by reliable provider evidence and approved terms.

## 4. Wallet balances and promotional credit

Display cash balance and promotional credit separately. Explain any expiry, eligible use, restrictions and reversal conditions before a promotion is accepted. Promotional credit must not be described as cash or withdrawable unless that feature is explicitly approved and legally supported.

Welcome minutes, referral bonuses and other incentives must remain disabled until YSCMT approves their funding source, eligibility, accounting treatment, expiry, fraud controls and customer-facing conditions. A number purchase or KYC completion must not automatically create a bonus before those controls are implemented and verified.

## 5. Top-ups, refunds and corrections

- A top-up is credited only after provider-side verification and reconciliation; a browser redirect or screenshot is not proof of payment.
- Show the amount, currency, fees (if any), merchant identity and final credited amount before checkout.
- Investigate duplicate payments, failed or pending top-ups, incorrect debits, duplicate call charges and provider reversals against original provider evidence and immutable ledger records.
- Refund only an amount that is verified as received and remains refundable after prior refunds, reversals and chargebacks. Never refund more than the eligible settled amount.
- Record every refund or correction as a new, balanced, idempotent compensating journal. Never edit or delete the original posted journal.
- Refunds must return through the original payment method where required or supported by the provider and applicable law. Any alternative route needs documented authorization, identity checks and fraud controls.
- Explain the request and status to the customer. Do not promise a fixed completion time until the payment provider's actual process and applicable legal deadlines have been confirmed.
- Keep provider fees, chargebacks, reversals and goodwill adjustments distinct in the accounting records. A goodwill credit is not proof that a payment was refunded.

## 6. Currency and foreign exchange

Do not imply that a NGN wallet can be funded or debited in another currency unless a supported flow has been implemented. If a transaction involves conversion, disclose the charge currency, settlement currency, conversion rate and timestamp, conversion fees and the amount the customer will receive or pay before confirmation. The server must use a documented, approved rate source and preserve the rate snapshot with the transaction.

## 7. Receipts, support and disputes

Provide a durable receipt or transaction record showing a non-sensitive reference, date/time, transaction type, amount, currency, fees/tax breakdown where applicable, status and support route. Never expose full card details, provider secrets, KYC documents or unnecessary phone numbers.

Give customers a clear way to report an incorrect charge or missing top-up. Preserve relevant evidence and audit history, acknowledge the case, investigate against provider and ledger records, and communicate the outcome. Restrict financial corrections to authorized staff and require a second review for material or exceptional adjustments.

## 8. Production approval checklist

Before publishing tariffs or enabling any real charge, obtain and record all of the following:

1. Written route-specific provider pricing and commercial terms.
2. Verified landed-cost model, FX assumptions, tax treatment and margin approval.
3. Legal and regulatory review of the service, pricing disclosures, refunds and customer terms in each intended market.
4. Approved tariff table, billing increment, minimum charge and rounding rules.
5. Server-side quote versioning, expiry, reservation limits and concurrency controls.
6. Dedicated CALLER database, balanced ledger, immutable journals, idempotent payment/refund workflows and reconciliation.
7. Provider signature verification, transaction verification, monitoring and tested incident procedures.
8. Customer receipts, support/dispute handling, privacy and retention controls.
9. End-to-end tests for duplicate events, partial failures, charge limits, refunds, reversals and restore/recovery.
10. Explicit business approval before live payment or calling is enabled.

## 9. Scope and non-activation

This policy is design guidance only. It does not connect a payment or voice provider, create a tariff, make a refund, move money, provision a database, enable a wallet, or authorize production use. The CALLER implementation must remain separate from YSCMT's existing Paystack webhook, Revenue system, Student Portal and their databases. Any production activation requires separate explicit approval.
