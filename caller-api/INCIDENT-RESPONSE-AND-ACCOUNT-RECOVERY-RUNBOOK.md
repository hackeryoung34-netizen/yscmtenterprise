# YSCMT CALLER incident response and account recovery runbook

**Status:** Pre-launch operational runbook draft. No live support queue, on-call rota, incident alerting, recovery service, security operations center or production CALLER system is connected. This document does not create a live emergency contact channel or authorize staff to access customer accounts.

## 1. Purpose and operating principles

Use this runbook to coordinate suspected account takeover, lost-device recovery, OTP abuse, wallet/payment anomalies, number hijacking, privacy incidents and service/provider security events.

- Protect people and limit further harm before restoring convenience.
- Verify the requester through an approved process before disclosing account-specific information or changing access.
- Use the smallest effective, time-bounded containment action.
- Preserve relevant evidence; do not delete, rewrite or fabricate records.
- Keep authentication, authorization, KYC, provider status and financial settlement as separate trust decisions.
- Require independent approval for high-impact actions as set out in the Admin Operations Policy.
- Communicate clearly without disclosing fraud thresholds, secrets or another person's information.
- Follow applicable legal, provider and contractual notification requirements after qualified review.

This runbook is not an emergency-calling service. Customers must use local emergency services for immediate danger.

## 2. Severity and prioritization

Assign severity based on credible impact, scope and urgency. Reassess when new evidence arrives.

| Severity | Example | Initial handling |
|---|---|---|
| SEV-1 Critical | Confirmed broad compromise, active exposure of identity/payment secrets, systemic unauthorized financial activity, or provider compromise affecting many accounts | Immediate incident lead, contain affected capability, preserve evidence, engage provider and legal/privacy leads |
| SEV-2 High | Credible individual account takeover with wallet or number misuse, confirmed KYC exposure, or repeated unauthorized admin access | Prioritized security review, scoped account/session containment and independent approval for sensitive changes |
| SEV-3 Moderate | Lost device, suspicious login, isolated OTP abuse, disputed call charge or a suspected but unconfirmed account issue | Standard security case queue, verify identity, investigate and apply proportionate safeguards |
| SEV-4 Low | General access question, non-urgent product issue or informational request without signs of compromise | Normal support handling |

Do not downgrade an incident solely because the affected customer has a small balance or is not a privileged user. Escalate immediately if scope is uncertain or evidence suggests a shared provider/system issue.

## 3. Roles and separation of duties

- **Support agent:** receives the report, creates a case, performs basic identity-safe triage and provides status updates. Cannot view secrets, reset MFA manually, change KYC outcomes or alter wallet records.
- **Security incident lead:** coordinates investigation and containment, assigns responders and maintains the incident timeline.
- **Identity/recovery reviewer:** evaluates account recovery evidence and requests provider-supported recovery actions.
- **Risk reviewer:** assesses suspicious calls, destinations, spend and abuse controls; cannot post financial corrections.
- **Finance reviewer:** investigates payment and ledger discrepancies and proposes corrections; cannot approve their own request.
- **Privacy/legal lead:** assesses personal-data impact, preservation and notification duties with qualified counsel.
- **Independent approver:** approves actions requiring two-person control and must not be the requester.
- **Provider liaison:** communicates with the relevant telecom, authentication, hosting or payment provider using approved business channels.

One person may hold more than one operational responsibility in a small team only where the policy permits it; required independent approvals must still be performed by a different authorized person. Do not create shared staff accounts.

## 4. Intake and safe verification

For every report:

1. Create a unique case reference and record the received time in UTC.
2. Record the issue category, short description, approximate event time, affected internal reference and a safe reply channel.
3. Ask the customer not to send passwords, OTPs, recovery codes, full card details, private keys or remote-device access.
4. Do not confirm whether another email, phone number or account exists.
5. Verify the requester using the approved identity/recovery procedure before revealing account-specific information or changing access.
6. If verification is incomplete, provide only general safety guidance and keep the case open for a safe follow-up.
7. Link related call, payment, number or authentication event IDs; avoid copying unnecessary raw data into case notes.

Support must never ask a customer to read an OTP aloud, send a screenshot of a one-time code, install remote-control software or transfer money to prove account ownership.

## 5. Account takeover or suspected compromise

### Triage

Collect only what is needed to understand:
- when the customer last had legitimate access;
- whether they still control a previously verified recovery channel or trusted device;
- which security notifications or unfamiliar sessions they observed;
- whether wallet activity, calls, messages, KYC details or number settings appear affected;
- whether the device, email account or phone number itself may also be compromised.

Do not rely on the caller ID, inbound phone number or possession of a SIM alone as proof of identity.

### Containment

The incident lead may request the narrowest supported protective measures under approved permissions, such as:
- revoke suspicious sessions or refresh tokens through the authentication provider;
- require fresh authentication and step-up verification;
- temporarily pause high-risk actions such as wallet spending, number transfer or recovery-contact changes where evidence justifies it;
- block a confirmed malicious API token or compromised integration credential;
- ask the relevant provider to investigate a suspected number or route compromise.

Record who requested, approved and applied each action, the scope, reason, start time and review/expiry time. Do not seize funds, issue a debit, permanently close an account or change account ownership as an automatic response to an alert.

### Recovery

1. Direct the customer to the official, provider-supported recovery route for the dedicated CALLER authentication service.
2. If the original recovery channel may be compromised, do not send recovery links or codes to that same channel as the sole proof.
3. Apply the approved higher-assurance recovery review for wallet-enabled, privileged or number-owning accounts.
4. Revoke compromised sessions and rotate affected credentials/factors using the provider's supported procedure.
5. Reconfirm recovery channels and re-enroll MFA only after identity and account ownership checks pass.
6. Keep high-risk actions restricted until required step-up checks and any independent review are complete.
7. Notify the customer through a safe verified channel, then document the restoration decision and reviewer.

Support staff must not manually set a password, ask for an existing password, create a replacement account to bypass checks or disclose internal recovery secrets.

## 6. Lost or stolen device

- Help the customer secure the device account and the email/phone recovery channels through their relevant providers.
- Revoke the lost device's CALLER sessions where the authentication service supports reliable session identification.
- Do not assume that a new SIM with the same number is sufficient proof to restore a wallet or privileged account.
- Require re-authentication and the approved recovery checks before adding a new trusted device or changing MFA.
- Review recent high-risk activity and preserve relevant event references.
- Remove device-specific trust only through an audited server-side action; do not delete the customer's account history.

## 7. OTP bombing, phishing and recovery abuse

When repeated OTP requests, suspicious recovery attempts or phishing reports occur:

1. Preserve challenge/event identifiers and timestamps, not OTP values.
2. Apply documented rate limits, resend cooldowns and temporary challenge restrictions.
3. Check for account enumeration, credential stuffing or a wider provider delivery issue.
4. Notify affected users where appropriate without revealing internal thresholds.
5. Escalate delivery abuse to the authentication or messaging provider using approved channels.
6. Review false positives and restore normal access when safe.

Never solve OTP delivery abuse by disabling verification for the affected account or sending codes through an unverified alternative channel.

## 8. Wallet, payment and call anomalies

For suspected unauthorized top-ups, debits, calls, refunds or number-related charges:

- Preserve the internal account, call, quote, reservation, payment and ledger journal references.
- Retrieve trusted provider transaction/call-detail records through authorized integrations.
- Distinguish a pending event from a final provider settlement or final call disposition.
- Compare accepted tariff version, reserved maximum, provider billable duration and posted ledger entries.
- Prevent further unauthorized high-risk activity only within the approved account/action limits.
- Escalate mismatches to finance and provider review.
- Do not manually edit balances, delete journals, replay provider events or issue an unverified refund.
- Any approved correction must be a new linked, balanced, idempotent compensating journal with independent approval.

A screenshot, browser redirect, customer-supplied status or unverified webhook payload is not proof of payment or call completion.

## 9. KYC, privacy or data exposure incident

If identity evidence, contact details, call metadata or other personal data may have been accessed improperly:

1. Restrict the affected storage path, credential, integration or staff access without destroying evidence.
2. Preserve access logs, object IDs, timestamps and relevant configuration versions.
3. Determine the data categories, affected records, time window, recipients and whether data was actually accessed or exfiltrated.
4. Engage the privacy/legal lead and relevant processor/provider promptly.
5. Assess legal, regulatory and contractual notification duties and deadlines for each affected jurisdiction with qualified counsel.
6. Notify affected individuals and authorities when required, using accurate and non-speculative language.
7. Rotate compromised credentials, review access permissions and verify containment.
8. Record remediation, deletion or preservation actions and follow-up checks.

Do not attach raw identity documents or full personal-data exports to ordinary incident tickets or broad email threads. Do not make public claims that no data was exposed until the investigation supports that conclusion.

## 10. Provider or platform security incident

For suspected compromise or outage involving voice, payment, authentication, hosting or messaging providers:

- Identify the exact provider account, environment, integration and affected capability.
- Stop or disable only the affected CALLER integration if safe and authorized; do not alter unrelated YSCMT services.
- Verify provider notices through an authenticated business channel.
- Preserve request IDs, event IDs, timestamps and sanitized response metadata.
- Reject unauthenticated callbacks and fail closed for payment, wallet, KYC and number lifecycle changes.
- Reconcile delayed, duplicated or missing provider events after recovery; never assume callback order.
- Require provider confirmation and internal review before resuming sensitive processing.

## 11. Evidence, audit and communications

Maintain a restricted incident record containing:
- incident and case IDs, severity and UTC timeline;
- affected internal account/resource IDs and minimized data categories;
- evidence references, source system and integrity metadata where available;
- actions requested, approvals, actors, reasons and results;
- provider communications and reference IDs;
- customer/regulator notifications and their approval;
- recovery, remediation and closure criteria.

Keep secrets and unnecessary personal data out of the incident record. Preserve original evidence according to an approved retention/legal-hold schedule. Do not modify source records; use linked annotations and follow-up records.

Customer updates should state what is known, what protective steps were taken, what the customer should do next and when the next update is expected. Do not promise a resolution time that depends on an unconfirmed provider or legal process. Avoid speculative attribution or exposing detection logic.

## 12. Closure and post-incident review

Close an incident only when:
- the affected capability is contained and verified stable;
- account ownership and access have been safely restored or a clear restriction remains documented;
- financial and provider events have been reconciled or assigned to a tracked exception;
- required customer/provider/legal notifications have been completed or formally tracked;
- evidence, approvals and remediation tasks are recorded;
- the incident lead has approved closure.

For SEV-1 and SEV-2 incidents, conduct a blameless post-incident review. Record the timeline, root/contributing causes, customer impact, detection gaps, decisions that worked or failed, corrective actions, owners and due dates. Track actions to completion and test that fixes work.

## 13. Readiness checklist before launch

Before relying on this runbook, YSCMT must:
1. Appoint named incident, security, privacy, finance and provider contacts with backup coverage.
2. Establish a staffed, published support channel and safe escalation path.
3. Implement case management, restricted access, immutable audit events and retention controls.
4. Verify provider-specific session revocation, account recovery, webhook verification and emergency disable procedures.
5. Implement narrow account/action restrictions with expiry, reason codes and independent approval.
6. Test tabletop scenarios for takeover, lost device, OTP bombing, payment fraud, KYC exposure and provider outage.
7. Confirm applicable notification duties, contractual response contacts and on-call coverage.
8. Approve customer communication templates and recovery verification standards.
9. Complete security, privacy and operational review and obtain explicit business approval.

## 14. Current non-production boundary

This is a documentation-only runbook. No support channel, ticket system, on-call rota, security alert, recovery action, account restriction, provider request or customer notification is activated by this commit. Do not connect this work to or modify YSCMT's Student Portal, Revenue, Social, existing Paystack webhook, databases, authentication settings or production routes. Any operational implementation or production activation requires separate review and explicit approval.
