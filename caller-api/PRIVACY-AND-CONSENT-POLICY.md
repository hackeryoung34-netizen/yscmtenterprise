# YSCMT CALLER privacy, data protection and consent policy

Status: product and governance design only. No production privacy notice, consent interface, data inventory, retention job, recording system or personal-data processing workflow is live. This document is not legal advice and does not establish compliance in Nigeria, Morocco or any other jurisdiction.

## 1. Privacy principles

YSCMT CALLER must be designed around:
- purpose limitation: collect and use data only for a clearly stated service, security or legal purpose;
- data minimization: collect the least data needed and avoid collecting data merely because it may be useful later;
- transparency: explain what is collected, why, who receives it, where it may be processed and how long it is retained;
- accuracy: provide a practical way to correct inaccurate account information;
- security: apply least privilege, encryption, access logging and secure deletion;
- accountability: document decisions, vendors, transfers, incidents and user requests;
- privacy by default: optional data collection and public discovery features start disabled.

## 2. Data inventory and purpose boundaries

Before launch, maintain an approved inventory that identifies each field, purpose, collection point, system of record, access roles, recipient/vendor, hosting region, retention rule and deletion method.

Potential data categories and boundaries:

| Category | Permitted purpose | Restrictions |
|---|---|---|
| Account identifiers and contact details | Account access, service notices and support | Do not publish or expose account existence |
| Authentication and security events | Protect accounts, detect abuse and investigate incidents | Never log passwords, OTPs, bearer tokens or raw recovery secrets |
| Phone numbers and call metadata | Route a requested call, show masked history, calculate and dispute charges | Do not use contact books for advertising or upload them by default |
| Wallet and payment references | Credit verified payments, reconcile and provide receipts | Do not store full card data or trust client-submitted payment status |
| KYC/identity evidence | Meet a documented, legally reviewed verification requirement | Collect only when necessary; segregate, encrypt and tightly restrict |
| Messages and reports | Deliver user-requested messages and investigate user-submitted reports | Do not routinely inspect private content or repurpose it for marketing |
| Device/network signals | Security, abuse prevention and service reliability | Minimize, document necessity, limit access and set a reviewed retention period |
| Support and dispute records | Investigate and resolve a user's case | Avoid copying entire conversations or unnecessary identity documents |

Do not collect precise location, contact lists, microphone audio outside an active user-initiated call, or call recordings by default. Any additional collection requires a documented purpose, necessity assessment, user-facing explanation and separate approval.

## 3. Consent and user choice

Consent must be specific, informed, freely given, affirmative and recorded where consent is the selected legal basis. Do not bundle optional consent with acceptance of essential service terms.

Provide separate, unselected-by-default choices for optional purposes such as:
- product announcements and marketing;
- optional contact discovery or address-book matching;
- optional analytics that are not strictly necessary;
- any future call recording or transcription feature.

For each choice, explain the purpose, data involved, recipients, retention approach and how to withdraw. Withdrawal must be as easy as giving consent and must not invalidate processing already lawfully completed. Do not make marketing consent a condition for basic calling or wallet access.

Essential processing must not be mislabeled as consent where another lawful basis is appropriate. Document the actual legal basis for each purpose with qualified privacy counsel before launch. Keep a versioned record of the notice shown, choice, timestamp, account reference and withdrawal; do not store unnecessary device or identity details in the consent record.

## 4. Microphone, contacts and call privacy

- Request microphone permission only when the user starts or joins a voice call, and explain why it is needed.
- Do not activate the microphone in the background or before the user clearly initiates a call.
- Address-book access must be optional; offer manual number entry as an alternative.
- Do not upload or retain address-book contents by default. If a separately approved discovery feature is introduced, complete a privacy assessment and provide a clear opt-in and deletion path.
- Do not record or transcribe calls by default.
- Any future recording feature requires jurisdiction-specific legal review, clear notice to all participants before recording, an appropriate lawful basis, controls to stop recording, strict access and retention limits, and a separate launch approval.
- Display clear indicators for microphone use and call state; stop capture when the call ends or is cancelled.
- Mask destination numbers in ordinary notifications, logs and activity screens.

## 5. Children and vulnerable users

Before launch, define an age policy and an age-appropriate onboarding and safeguarding process with legal review. Do not knowingly collect children's identity documents or enable targeted advertising to children without a documented lawful basis and required safeguards. If the service cannot safely support a user under its approved minimum age, provide a clear, respectful restriction and data-handling process.

## 6. Sharing, processors and international transfers

Maintain a vendor register for telecom operators, payment processors, identity/KYC vendors, hosting, analytics, customer support and messaging providers. For each vendor, document:
- service and data categories received;
- purpose and processing instructions;
- hosting and support access locations;
- security controls and breach-notification commitments;
- subcontractors and onward transfers;
- retention, return and deletion obligations;
- contract, audit and exit arrangements.

Before processing data across borders, determine the applicable requirements in every relevant jurisdiction, document transfer safeguards and obtain qualified legal review. Do not assume that choosing a hosting region alone resolves international-transfer obligations. Do not sell personal data or provide it to advertisers.

## 7. User rights and privacy requests

Provide a verified route for users to request access, correction, deletion, restriction, objection, portability or withdrawal where those rights apply under relevant law.

- Verify identity proportionately before disclosing or changing account data.
- Search relevant CALLER systems and approved processors; do not search or alter unrelated YSCMT products as part of a CALLER request.
- Explain any lawful reason a record must be retained, such as an unresolved payment dispute or legal obligation.
- Separate account closure from deletion of records that must lawfully be retained.
- Record the request, verification, systems searched, decision, response and completion evidence.
- Publish response procedures and deadlines only after jurisdiction-specific legal review.

## 8. Security and access

- Encrypt data in transit and at rest; manage keys separately from application data.
- Apply least privilege, MFA for privileged access and audited support access.
- Segregate KYC evidence from wallet and call records.
- Use masked identifiers in routine logs and analytics.
- Prohibit secrets, OTPs, full card details, raw identity documents and unnecessary message content in logs.
- Restrict exports and bulk access; require a documented purpose and approval.
- Test backup restoration, access revocation, deletion workflows and incident response.
- Do not place personal data or production secrets in source control, app bundles or public issue trackers.

## 9. Retention and deletion

No universal retention duration is set by this design. Before launch, create a field-level retention schedule based on purpose, legal obligations, payment/telecom requirements, dispute windows and data minimization. Define separate periods for account data, call metadata, payment/ledger records, KYC evidence, security logs, support cases, consent records and backups.

When a period expires, securely delete or irreversibly anonymize data unless a documented legal hold or other lawful retention requirement applies. Expiry of a legal hold must trigger a review. Backup deletion must follow a documented lifecycle and must not be represented as immediate if backups age out on a schedule.

## 10. Privacy incidents

Maintain an incident process to:
1. detect, report and triage suspected unauthorized access, loss or disclosure;
2. contain access and preserve necessary evidence;
3. identify affected data, users, vendors and jurisdictions;
4. assess risk and applicable notification duties with qualified counsel;
5. notify regulators and affected people where legally required and within applicable timelines;
6. remediate the cause, rotate compromised credentials and verify recovery;
7. document decisions, lessons learned and corrective actions.

Do not conceal incidents, silently erase evidence or make unsupported assurances that no data was exposed.

## 11. Launch acceptance gates

Before any real personal data is collected, complete:
- jurisdiction-specific legal review for Nigeria, Morocco and each launch market;
- a data-protection impact/risk assessment where required or appropriate;
- an approved data inventory, privacy notice, terms and lawful-basis register;
- vendor due diligence and written data-processing terms;
- cross-border transfer assessment and safeguards;
- age policy and safeguarding review;
- consent, withdrawal, rights-request and account-closure flows;
- field-level retention schedule and tested deletion/backup lifecycle;
- access controls, encryption, audit, incident response and breach exercises;
- user testing of microphone, contacts and privacy settings;
- independent security review and explicit production approval.

This policy is not a legal compliance certification and does not activate data collection. Do not connect it to existing YSCMT Student Portal, Social, Revenue or Paystack systems. No call recording, contact upload, marketing opt-in, KYC collection or cross-border personal-data transfer may be enabled solely on the basis of this design document.
