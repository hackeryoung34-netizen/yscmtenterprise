# YSCMT CALLER number provisioning and KYC security policy

**Status:** Pre-launch design only. No number inventory, number-ordering integration, KYC vendor, identity-document upload, verification decision engine or number assignment workflow is live. This policy is not legal advice and does not establish regulatory compliance in Nigeria, Morocco or any other country.

## 1. Purpose and non-activation

This policy defines safeguards for a future optional phone-number service and any identity verification that a telecom provider, regulator, payment partner or applicable law may require.

- Do not promise that a Nigerian number, or a number from any other country, is available until a provider confirms inventory, eligibility, permitted use and the applicable commercial terms.
- Do not imply that purchasing or being assigned a number makes the customer its legal owner. Explain whether the arrangement is an assignment, rental or other provider-authorized use.
- Do not collect identity documents, selfies, proof of address or other KYC evidence until the exact requirement, lawful basis, vendor, storage location, retention period, access model and customer notice have been reviewed and approved.
- Do not activate number ordering, KYC collection, number assignment, renewal or welcome-minute rewards through this design document.
- Number availability and eligibility are country-, number-type-, provider- and use-case-specific. A provider's requirements must be confirmed in writing for the actual product and customer location.

## 2. Number availability and eligibility

Before offering a number, the server must confirm all of the following from an approved provider integration or authoritative inventory:

1. The number is available and orderable for the selected country and number type.
2. The customer's verified account and declared use case meet the provider's current eligibility rules.
3. The required business, address, identity or local-presence documents have been accepted where applicable.
4. The intended voice, SMS, caller-ID and messaging features are actually supported for that number.
5. The provider has authorized YSCMT to resell, assign or facilitate use of the number in the proposed customer model.
6. Pricing, recurring rental, taxes, renewal, cancellation, porting and number-recovery conditions are known and disclosed.
7. Any required local telecom, numbering, consumer-protection and privacy review has been completed.

Never infer availability from a country flag, a sample number, a marketing page or an old provider response. Never fabricate a number or present a test/sandbox number as a real assigned number.

## 3. KYC necessity and proportionality

KYC must be requirement-led, not collected indiscriminately. Before each KYC flow, record:

- The specific provider, legal or documented risk requirement that makes verification necessary.
- The exact data fields and document types required by that requirement.
- Whether a less intrusive method can satisfy it, such as verified contact details or a provider-hosted verification page.
- The markets and number types for which the requirement applies.
- The decision owner, escalation route, retention period and deletion method.

Do not require full identity verification merely to browse public product information or create a basic account unless a reviewed legal or security requirement makes it necessary. Clearly distinguish account contact verification from identity KYC; an OTP proves control of a channel at a point in time, not legal identity or address.

## 4. Customer notice and consent

Before collecting KYC information, provide a concise notice that identifies:

- Why verification is required and which service or number feature depends on it.
- Which fields and documents are required and which are optional.
- Whether YSCMT or a named verification/telecom provider receives the information.
- The countries or regions where the information may be stored or processed, including any cross-border transfer.
- How long the information or decision evidence is retained and how the customer can exercise applicable rights.
- What happens if the customer declines, abandons or fails verification, including any refund or number-order consequences.

Do not bundle optional marketing, contact discovery, analytics or call recording consent with KYC. Do not describe a legally required processing activity as optional consent. Obtain qualified privacy advice on the correct legal basis and present separate choices where consent is appropriate.

## 5. Secure collection and storage

Prefer a reputable provider-hosted KYC flow that returns a signed, minimal verification result, where commercially and legally suitable. If YSCMT must handle evidence directly:

- Use a dedicated, access-controlled document store separate from application logs, analytics, public uploads and ordinary profile media.
- Encrypt documents in transit and at rest; manage encryption keys separately with restricted access and rotation.
- Use short-lived, single-purpose upload grants; validate file type, size and content, scan uploads, and reject executable or malformed files.
- Do not expose permanent document URLs. Serve access only through narrowly authorized, short-lived retrieval links.
- Never place identity images, document numbers, full dates of birth, addresses, selfies, OTPs or verification secrets in logs, URLs, analytics, support notifications or error traces.
- Restrict raw evidence to specifically authorized KYC reviewers; ordinary support and general administrators should see only the minimum status and masked reference required for their role.
- Audit every view, download, export, status change and manual override. Alert on unusual access and bulk retrieval.
- Do not use KYC documents for advertising, face recognition, unrelated profiling, contact discovery or model training.
- Maintain tested deletion, legal-hold and vendor deletion procedures, including copies and backups according to the approved retention schedule.

Do not begin direct document collection until a security review has verified the storage, access, malware scanning, key management, retention and incident-response controls.

## 6. Verification decisions and appeals

Use explicit states such as `not_required`, `required`, `pending`, `verified`, `rejected`, `expired` and `manual_review`. Define allowed transitions server-side.

- A client must never set its own KYC status or upload a self-asserted provider approval.
- Accept verification results only from an authenticated, provider-specific integration with signature verification, replay protection and account/case correlation.
- Store the provider case reference, decision, relevant timestamps, policy/version and minimal reason category; avoid duplicating raw evidence when the provider can retain it securely.
- Do not automatically reject a person solely because of an ambiguous match, document image quality issue or unsupported automated score. Route uncertain cases to trained human review.
- Give the customer a clear, privacy-safe explanation category and a way to correct information or appeal, unless disclosure is prohibited by law.
- Keep reviewer permissions separate from ordinary support. Require a second authorized review for exceptional overrides or high-impact decisions.
- Record the reviewer, reason, evidence reference and decision timestamp. Do not permit silent status edits.

## 7. Number assignment, lifecycle and customer controls

A number may be assigned only after the provider confirms the order and all applicable eligibility checks pass. The workflow must be idempotent and persist the provider order reference before displaying a successful assignment.

For each assigned number, retain a protected record of:
- Internal account and number-assignment IDs.
- Provider and provider-account identifiers.
- Number in encrypted/restricted form, with masked display in ordinary interfaces.
- Country, number type and explicitly supported capabilities.
- Assignment, activation, renewal, suspension, cancellation and release timestamps.
- Rental price, billing currency, tax and the accepted terms/tariff version.
- Provider order reference and the latest authoritative lifecycle state.

Clearly disclose recurring charges, renewal date, cancellation cutoff, grace period, suspension/recovery rules, number recycling risk, portability limits and what happens to incoming calls or messages after cancellation. Do not promise permanent retention, portability or exclusive ownership unless the provider contract and local rules expressly support it.

Number changes, cancellations, renewals and port-out requests must require authenticated, risk-appropriate confirmation and produce an audit event. Never release or reassign a number based solely on a client request or a delayed webhook. Confirm the final provider state and handle late events safely.

## 8. Caller ID, messaging and safety

- Present only caller IDs and numbers that the provider has authorized for the account and route.
- Never allow arbitrary caller-ID spoofing or impersonation of another person, company or public service.
- Verify number control using an approved provider method before enabling any feature that requires it.
- Enforce destination, messaging, velocity and spend limits under the fraud policy.
- Respect recipient consent, blocking, opt-outs and local restrictions. Do not use a newly assigned number to bypass prior blocks or spam controls.
- Do not assume SMS, short codes, emergency calling, inbound calling or number portability are included merely because voice calling is supported.
- Do not market CALLER as an emergency service. Emergency-call capability remains unavailable unless separately authorized, implemented and tested with the relevant licensed operator.

## 9. Welcome minutes and promotional eligibility

Any proposed welcome minutes linked to number purchase or KYC must remain disabled until a separate promotion specification and approval establish:

- The funding source and accounting treatment.
- Exact eligible number types, markets, customer criteria and activation event.
- Whether the benefit is one-time, its expiry and eligible destinations.
- Whether calls consume promotional minutes before cash balance and how partial minutes are handled.
- Abuse controls for duplicate accounts, recycled numbers, payment reversals and provider order cancellations.
- Clear customer terms, support handling and treatment on number cancellation or account closure.

KYC completion alone must not trigger a reward unless the published promotion expressly says so and all legal, privacy, accounting and fraud reviews approve it. Never make a customer purchase an unnecessary service or surrender extra personal data solely to obtain an undisclosed benefit.

## 10. Retention, deletion and incidents

Create a data-retention schedule by evidence type and jurisdiction before collection. Retain only what is required for the documented purpose, provider contract, legal obligation or active dispute. Define deletion from primary storage, replicas, backups and vendor systems, subject to lawful preservation requirements.

Treat unauthorized KYC access, document exposure, account takeover, number hijacking and wrongful number reassignment as security incidents. Preserve necessary evidence, restrict access, notify the designated incident lead, assess legal/vendor notification duties and communicate with affected customers as required. Do not include raw identity documents in incident tickets or general reports.

## 11. Production readiness gates

Before number or KYC functionality can be enabled, YSCMT must complete and approve:

1. Provider due diligence, written authorization, country-specific inventory and number eligibility requirements.
2. Legal and telecom review for each intended market and customer model.
3. A documented necessity and privacy assessment for each KYC field and evidence type.
4. Vendor due diligence, data-processing terms, cross-border transfer review and retention/deletion commitments.
5. Secure upload/storage architecture, access controls, encryption, malware scanning, audit logs and incident response.
6. Provider-authenticated callbacks, idempotent number-order lifecycle, reconciliation and safe cancellation/release handling.
7. Customer notices, support/appeal process, number pricing, recurring billing and refund disclosures.
8. Independent security testing and operational runbooks.
9. Explicit business approval before any real KYC data is collected or any number is ordered, assigned or charged.

## 12. Separation from existing YSCMT systems

Any future CALLER number and KYC service must use its own reviewed data model, access boundaries and provider integrations. Do not connect it to, reuse or modify YSCMT's Student Portal database, Revenue system, Social uploads, existing Paystack webhook or unrelated customer records. No existing site, route, account, payment flow or production setting is changed by this policy.

**This document is a design safeguard, not an implementation or activation.** No real phone number is ordered, no KYC data is collected, no customer is verified, and no bonus or payment is enabled by adding it to the repository.
