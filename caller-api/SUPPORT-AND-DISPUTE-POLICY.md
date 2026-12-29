# YSCMT CALLER customer support, complaints and disputes policy

Status: service-design policy only. No support inbox, ticket database, staffed support operation, refund workflow or customer-facing complaint channel is live.

## Goals

Provide a safe, traceable way for customers to report problems with accounts, calls, messages, wallet funding, charges, privacy and service availability. Handle cases fairly, protect personal data and keep financial records intact.

## Supported case categories

- **Account and access:** sign-in problems, suspected account takeover, lost access and account closure requests.
- **Call quality and completion:** failed connection, unexpected disconnection, poor audio, incorrect duration or a disputed call charge.
- **Wallet and payments:** pending or missing top-up, duplicate payment, incorrect amount, refund request, chargeback or settlement mismatch.
- **Identity and verification:** KYC delay, incorrect status, correction request or appeal.
- **Messaging and safety:** spam, impersonation, harassment, unwanted contact, blocking/reporting and account safety.
- **Privacy and data rights:** access, correction, deletion request, consent question or suspected data exposure.
- **Technical and availability:** app failure, service interruption, accessibility issue or device compatibility.
- **Other:** general product feedback and requests not covered above.

## Intake and acknowledgement

A future support channel should:
- Provide an accessible in-app route and a published alternative contact route before launch.
- Issue a unique case reference and confirm receipt without exposing whether another person has an account.
- Capture only the minimum details needed: category, short description, relevant approximate time, affected transaction/call reference and preferred safe reply channel.
- Allow a customer to submit a case without uploading identity documents unless a secure, justified verification step is required.
- Explain that customers must never send passwords, one-time codes, full card details or wallet recovery secrets to support.
- Publish operating hours, expected response targets and escalation routes before accepting live customers. Do not promise a resolution deadline until staffing and provider dependencies have been tested.

## Identity and case access

- Verify the requester proportionately before disclosing account-specific information or changing account settings.
- Do not reveal another customer's identity, account existence, call details, messages or payment data.
- Limit staff access to assigned cases and masked records; log sensitive case reads.
- Use a secure upload mechanism only if identity evidence is genuinely necessary; never request documents through ordinary chat or email.
- Keep case notes factual, relevant and respectful. Avoid copying entire message histories or raw provider payloads.

## Call and billing dispute handling

1. Record the user's claim and case reference without prejudging the outcome.
2. Retrieve the relevant internal call ID, quote, reservation, provider call-detail record and ledger references through authorized server-side tools.
3. Compare timestamps, billable duration, tariff version, billing increment, taxes, reservation cap and provider-reported outcome.
4. Explain the result in clear language, including any uncertainty or provider dependency.
5. If a correction is approved, create a new linked, idempotent compensating ledger entry; never edit or delete a posted financial entry.
6. Escalate provider mismatches and suspected call pumping or route faults to the appropriate operator.
7. Record the reviewer, evidence references, decision, policy version and customer notification.

A provider's call record is evidence to reconcile, not an instruction to debit a customer automatically. Do not charge for a failed or unconnected call unless the approved customer terms and verified provider/billing evidence clearly permit the charge.

## Wallet and payment disputes

- Verify payment status from an authenticated provider source; never rely on screenshots or client-submitted status as proof of settlement.
- Distinguish pending, successful, reversed, failed, disputed and refunded states.
- Prevent duplicate credit by enforcing unique provider references and idempotent processing.
- Do not promise an instant refund while a provider reversal or bank investigation is pending.
- Require independent approval for manual refunds or wallet corrections under the admin two-person approval policy.
- Keep the original ledger journal immutable; record any approved correction as a linked compensating journal.
- Escalate chargebacks and provider settlement differences to finance review with an auditable evidence trail.

## Safety, abuse and urgent reports

- Provide a clear route to report threats, harassment, impersonation, account takeover and suspected fraud.
- Offer user blocking/reporting controls in the product design, with proportionate review and an appeal route.
- Prioritize containment of active account compromise through a verified, narrowly scoped process.
- Do not promise emergency-service functionality. The product must clearly disclose that emergency calling is not supported unless separately approved, licensed and technically verified.
- Preserve relevant evidence under a documented legal/incident hold when required; do not silently erase or circulate sensitive material.

## Resolution, escalation and appeal

Every resolved case should include:
- case reference and issue category;
- concise summary of the investigation and evidence sources;
- decision and reason in plain language;
- any action taken and its effective time;
- whether a provider or external party is still involved;
- available next step, escalation or appeal route.

A customer should be able to request a second review of a material decision. Where practical, assign a reviewer who did not make the original decision. Do not expose fraud thresholds, security controls or another person's data in an explanation.

## Privacy, retention and quality

- Set retention periods by case category after legal and privacy review; apply legal holds only where justified.
- Restrict exports and bulk searches; require reason, approval and audit.
- Do not put passwords, OTPs, bearer tokens, API secrets, full card data or unnecessary identity documents in case notes or logs.
- Define access, correction and deletion handling for support records before collecting real customer data.
- Review complaint themes, repeat failures, time-to-acknowledge, time-to-resolution, reopen rates and appeal outcomes using minimized reporting.
- Train staff on privacy, respectful communication, fraud escalation and financial-record integrity.

## Launch acceptance gates

Before accepting real customer cases, implement and test:
- secure authenticated intake and a safe alternative contact channel;
- ticket references, status transitions, assignment and escalation;
- role-based access, case-level authorization and immutable audit events;
- provider/ledger evidence lookup with masking and read-only defaults;
- approved refund and compensating-entry workflows;
- privacy retention, deletion/legal-hold and data export controls;
- customer notifications, complaint and appeal paths;
- staffing, published hours, response targets and incident escalation;
- accessibility, abuse reporting and negative authorization tests.

This document does not create a support service, ticket system, refund capability, customer promise or live contact channel. Do not connect it to YSCMT's existing Student Portal, Social, Revenue or Paystack systems. Launching customer support or accepting real disputes requires separate implementation, operational readiness and explicit approval.
