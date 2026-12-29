# CALLER admin operations and case-review policy

Status: governance design only. No admin console, case queue, privileged account, audit database or enforcement workflow is live.

## Roles and separation of duties

- **User:** access only to their own account and permitted self-service actions.
- **Support:** may view a minimized support profile and open a case; cannot change wallet balances, KYC outcomes, tariffs, provider routes or privileged roles.
- **Risk reviewer:** may review assigned fraud signals and recommend a proportionate restriction; cannot post or reverse financial entries.
- **Finance reviewer:** may review payment/call reconciliation exceptions and request a correction; cannot approve their own correction.
- **Admin:** manages approved operational settings and case assignments; does not automatically receive database-owner or secret-manager access.
- **Super admin:** manages role assignments and emergency access under stronger authentication and audit controls; cannot bypass immutable financial history.
- **Migration/database owner:** separate technical identity, not a normal application admin.

Roles must be loaded from trusted server-side records. Never accept a role, permission, account status, KYC result or approval flag from a client request.

## Privileged access requirements

- Require MFA and recent re-authentication for privileged actions.
- Use least privilege and deny by default.
- Scope support/risk access to assigned cases and the minimum data required.
- Mask phone numbers, payment references and identity details by default.
- Require a reason code and case reference for sensitive reads and every administrative mutation.
- Apply time-limited elevation for exceptional access; expire it automatically.
- Review privileged membership periodically and immediately revoke access when no longer needed.
- Never expose provider secrets, signing keys, raw payment payloads or full KYC documents in the admin UI.

## Case workflow

1. Create a case from a minimized, correlated event; preserve source event IDs and timestamps.
2. Classify the case (account security, payment dispute, call abuse, provider mismatch, privacy request or operational incident).
3. Assign an authorized reviewer; prevent the subject of the case from reviewing their own case.
4. Record evidence references, not unnecessary copies of sensitive source data.
5. Record findings, confidence, policy version and proposed action.
6. For high-impact action, require a second independent approver.
7. Apply only the approved, time-bounded action through a narrow server-side command.
8. Notify the affected user where legally and operationally appropriate, without exposing exploitable detection thresholds.
9. Provide a support/appeal path and record the outcome.
10. Close the case only after evidence, decision, approvals and follow-up are recorded.

## Two-person approval matrix

Require two distinct authorized people for:
- manual wallet correction, refund or compensating ledger journal;
- permanent account closure for suspected abuse;
- exceptional limit increase or removal of a risk restriction;
- changing tariffs, destination allowlists or provider routing;
- granting or changing admin/super-admin access;
- exporting sensitive personal or KYC data;
- emergency break-glass access.

The requester must not approve their own request. No approval process may edit or delete posted ledger entries; financial corrections must be new, linked, idempotent compensating entries.

## Audit event minimum

For each privileged read, decision or action, record:
- immutable event ID and UTC timestamp;
- authenticated actor ID and server-loaded role;
- action and target internal ID;
- case/ticket reference and reason code;
- approval actor IDs where required;
- policy/version reference;
- result (allowed, denied, completed, failed);
- correlation ID and source event references.

Do not record passwords, OTPs, bearer tokens, API secrets, raw KYC documents or unnecessary message contents. Protect audit records from ordinary admin modification and deletion; restrict access and define retention before launch.

## Emergency access

Break-glass access must be disabled by default, require documented incident justification and strong authentication, be time-limited, generate immediate alerts and receive independent post-incident review. It must not grant permission to alter or erase immutable ledger history.

## Production acceptance gates

Before enabling admin operations, implement server-side route authorization, actual database grants and RLS, MFA/session revocation, immutable audit persistence, case assignment and approval state machine, alerting, backup/restore, retention controls and negative authorization tests using the production runtime role.

This policy does not create roles, users, tables, grants, workflows or live controls. Do not connect it to existing YSCMT Student Portal, Revenue, or Paystack systems. All real administrative privileges and high-impact actions require separate implementation review and explicit approval.
