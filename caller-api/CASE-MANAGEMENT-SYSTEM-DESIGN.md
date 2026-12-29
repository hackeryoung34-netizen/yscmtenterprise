# YSCMT CALLER case management system design

Status: design specification only. No ticket API, support inbox, case database, admin console, notification worker or staffed support service is live.

## 1. Purpose and scope

Define a dedicated, auditable case-management workflow for YSCMT CALLER. It supports customer reports about account access, calls, wallet funding, billing disputes, KYC, privacy, messaging abuse and service availability.

This design extends (but does not replace) `SUPPORT-AND-DISPUTE-POLICY.md` and `ADMIN-OPERATIONS-POLICY.md`. It must remain isolated from the existing YSCMT website, Student Portal, Social, Revenue systems and Paystack webhook.

## 2. Case lifecycle

Use explicit server-controlled states:

- `new`: accepted and assigned a unique opaque case reference.
- `triaged`: category, priority and required team identified.
- `in_review`: an authorized reviewer is investigating.
- `waiting_for_customer`: a specific, safe clarification is requested.
- `waiting_for_provider`: an external operator or payment provider response is required.
- `decision_pending_approval`: a high-impact action awaits an independent approver.
- `resolved`: decision and customer-facing explanation recorded.
- `closed`: follow-up period ended and closure requirements met.
- `reopened`: new evidence or a valid appeal requires further review.

All transitions must be validated on the server. Clients cannot set a case to resolved, approve an action, assign themselves privileged access or change the audit history. Reopening creates a new transition event; it does not erase the prior resolution.

## 3. Case reference and minimum data model

Generate a random, non-sequential public reference that reveals no account ID or database sequence. Keep internal identifiers separate from customer-visible references.

Logical records (proposed only; no SQL migration is included):

### Case
- Internal UUID and opaque public reference.
- Owning CALLER account ID, nullable only for a pre-authentication report.
- Category, concise subject, minimized description and priority.
- Current state, assigned team and assigned reviewer.
- Created, updated, first-acknowledged, resolved and closed timestamps.
- Source channel, correlation ID and policy version.
- Customer-visible summary kept separate from internal notes.

### Case event
- Immutable event ID, case ID, UTC timestamp and actor identity/type.
- Previous and next state, event type, reason code and correlation ID.
- Minimal structured metadata; no credentials, OTPs, full card data or raw identity documents.

### Evidence reference
- Case ID, evidence type, internal source identifier, captured timestamp and integrity digest where appropriate.
- Access classification, retention category and legal-hold marker.
- Store a pointer to an authorized CALLER record or provider reference, not a duplicate copy of the entire payload.
- Evidence access is separately audited and must be denied by default.

### Assignment and approval
- Assignment history with actor, recipient, timestamp and reason.
- Approval request with action type, requester, independent approver, decision, expiry and linked case.
- Requester and approver must be distinct people. Expired or withdrawn approvals cannot be reused.

### Customer message
- Case ID, sender type, safe channel, message body, delivery status and timestamp.
- Keep customer-visible messages separate from staff-only notes.
- Attachments are disabled by default until malware scanning, access controls, retention and secure storage are implemented.

## 4. Categories and routing

- Account/access and suspected takeover -> Support; security incidents also route to Risk.
- Call quality, unexpected disconnection and disputed duration -> Support with read-only provider evidence review.
- Wallet top-up, duplicate payment, refund and charge dispute -> Support plus Finance review.
- KYC status and correction -> restricted KYC reviewers only.
- Harassment, spam, impersonation and abuse -> Trust/Safety or Risk.
- Privacy and data-rights requests -> designated privacy lead.
- Service outage and provider fault -> Operations, with incident linkage.
- Other product feedback -> Support.

Routing is a proposal. Do not publish staffing names, response promises or operating hours until the operation is staffed and tested.

## 5. Priority and response handling

Use priority labels for internal triage, not as a promise of resolution time:

- P0 critical: active account compromise, suspected exposure of sensitive data, systemic payment integrity failure or widespread service/security incident.
- P1 high: suspected unauthorized wallet movement, account takeover with ongoing risk, or material call/payment issue affecting multiple customers.
- P2 normal: individual billing, call-quality, KYC or access issue without active compromise.
- P3 low: general question, feature request or non-urgent feedback.

Define acknowledgement and resolution targets only after support coverage, provider dependencies and escalation staffing are verified. If a provider is involved, tell the customer that the case is awaiting external evidence without guaranteeing the provider's response time.

## 6. Proposed API surface (not implemented)

All endpoints below are proposals and must require authenticated, server-side authorization. Use opaque identifiers, strict request schemas, rate limits, idempotency for creation and state-changing actions, and generic not-found responses where revealing case ownership would leak information.

- `POST /v1/support/cases`: create a case; accept only category, concise subject, description and optional safe correlation/reference fields.
- `GET /v1/support/cases`: list only the caller's own cases with pagination and minimized summaries.
- `GET /v1/support/cases/{caseId}`: retrieve an owned case and customer-visible messages only.
- `POST /v1/support/cases/{caseId}/messages`: append a customer message to an owned, eligible case.
- `POST /v1/support/cases/{caseId}/reopen`: request reopening with a reason; server decides whether reopening is allowed.
- `GET /v1/admin/support/cases`: privileged, filtered queue; require Support role and case scope.
- `POST /v1/admin/support/cases/{caseId}/assign`: assign to an eligible team/reviewer and record reason.
- `POST /v1/admin/support/cases/{caseId}/transition`: apply an allowed workflow transition.
- `POST /v1/admin/support/cases/{caseId}/decision`: record findings and proposed resolution; high-impact actions create approval requests instead of executing immediately.
- `POST /v1/admin/support/approvals/{approvalId}/decision`: independent authorized approval or rejection.
- `GET /v1/admin/support/cases/{caseId}/evidence`: return minimized evidence references only after case-level authorization and audit.

Never expose a generic endpoint that lets a support agent directly edit wallet balances, ledger entries, KYC status, provider routes, tariff values or user roles.

## 7. Authorization and separation of duties

- Customer: read and message only their own cases.
- Support: triage and respond to assigned cases; no wallet posting, KYC approval, role administration or secret access.
- Risk: review assigned abuse/security cases and recommend restrictions; cannot post financial corrections.
- Finance: inspect payment/call reconciliation evidence and propose corrections; cannot approve their own request.
- Privacy reviewer: handle data-rights cases with narrowly scoped access.
- Admin: manage queues and approved assignments; does not automatically gain database-owner privileges.
- Super admin: manage privileged membership with MFA and audit; cannot bypass immutable financial history.

Load roles and account status from trusted server-side records. Enforce case ownership and assignment in both API authorization and database access controls. Apply least privilege, deny by default and audit sensitive reads.

## 8. Financial, KYC and privacy safeguards

- A support ticket is not proof that a payment settled, a call connected or a refund is due.
- Verify provider events and ledger records server-side; never accept screenshots or client-supplied status as settlement proof.
- Financial corrections require the approved two-person workflow and a new linked compensating journal. Never edit or delete a posted ledger entry.
- KYC reviewers should see only the minimum status and evidence necessary; support agents should not receive raw identity documents by default.
- Do not place passwords, OTPs, bearer tokens, API secrets, full card details or unnecessary personal data in ticket text, notes, logs or notifications.
- Avoid revealing whether another phone number or email has a CALLER account.
- Define retention, deletion, legal hold, access and correction rules before collecting real case data.

## 9. Notifications and customer communication

Send only generic notification previews such as “There is an update to your support case.” Do not include sensitive case descriptions, phone numbers, KYC outcomes, payment details or call destinations in lock-screen notifications or email subject lines.

Use verified contact channels, notification preferences, delivery retries and suppression for bounced/invalid destinations. A failed notification must not alter the case state. Record delivery outcome without storing unnecessary message-provider payloads.

## 10. Audit, abuse prevention and operational controls

Record case creation, reads of sensitive evidence, assignment, state changes, staff notes, customer messages, approvals, exports and closure. Audit records must be append-only for ordinary application roles and protected from support/admin deletion.

Apply per-account and per-IP rate limits, spam controls, duplicate detection, safe text rendering, output encoding and attachment restrictions. Prevent staff from searching arbitrary customer accounts without a case reference and recorded reason. Alert on bulk access, unusual exports, repeated denied access and suspicious approval patterns.

## 11. Acceptance tests before production

- Customer A cannot list, read, message or reopen Customer B's case.
- A Support role cannot access unassigned restricted cases or raw KYC evidence.
- A Finance reviewer cannot approve their own refund or wallet correction.
- A case cannot skip mandatory review or approval states.
- Duplicate create/message requests with the same idempotency key do not duplicate records.
- Invalid transitions, expired approvals and revoked sessions fail closed.
- Customer-visible responses never include staff-only notes or internal evidence.
- Sensitive reads and all privileged mutations produce auditable events.
- A provider timeout or notification failure cannot silently resolve or discard a case.
- Retention, deletion and legal-hold behavior is tested against a disposable isolated database.
- Backup restoration and incident response are exercised before launch.

## 12. Explicit non-activation boundary

This document does not create an API, database tables, support inbox, admin dashboard, notification service, staff accounts or live customer contact channel. It does not authorize a production migration, paid provider, KYC collection, refund, wallet adjustment, account restriction or deployment.

Before implementation, review this design against the support, admin, privacy, authorization and database policies; create a separate migration proposal; test it in an isolated disposable environment; complete security/legal/operational review; and obtain explicit approval for any production-facing change.
