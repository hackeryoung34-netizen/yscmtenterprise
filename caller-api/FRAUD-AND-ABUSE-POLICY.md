# CALLER fraud and abuse prevention policy

Status: design policy only. No risk engine, blocking rule, monitoring pipeline, KYC provider or live call control is connected.

## Objectives and principles

Protect customers, the wallet ledger, telecom partners and service availability while minimizing unnecessary friction for legitimate callers.

- Apply controls consistently and proportionately to observable account and transaction behavior.
- Do not use protected or sensitive personal characteristics as fraud signals.
- Do not treat nationality, ethnicity, religion, political views or contact-list contents as standalone risk indicators.
- Prefer step-up verification, temporary limits and human review over permanent account closure when evidence is uncertain.
- Give users a safe support and appeal path without revealing internal detection thresholds.
- Keep enforcement decisions auditable, time-bounded and reversible by authorized staff.

## Threat scenarios

- Automated account creation and credential stuffing.
- Account takeover followed by rapid wallet spending.
- Stolen payment instruments, disputed top-ups or repeated chargebacks.
- SIM-box, premium-rate, international route or destination abuse.
- Repeated short calls, call pumping, artificial traffic or collusion.
- Promo/welcome-credit farming and referral abuse.
- API scraping, quote enumeration, OTP bombing and messaging spam.
- Provider callback replay, forged status updates and event flooding.
- Insider misuse of support/admin privileges.

## Layered controls to implement

### Account and authentication
- Rate-limit registration, login, password reset and OTP requests by account, device/session and network signals.
- Use breached-password checks where lawful, MFA for privileged users and secure session revocation.
- Detect unusual sign-in changes and require step-up verification before sensitive changes.
- Never expose whether an email or phone number is registered in public authentication responses.

### Wallet and payments
- Enforce server-side amount limits, unique payment references and idempotent settlement.
- Delay or restrict high-risk spending after a payment risk event according to a disclosed, legally reviewed policy.
- Do not accept client-provided payment status, wallet balance, tariff or refund amount.
- Apply velocity and cumulative spend limits; make all limit changes auditable.
- Handle chargebacks and disputes through explicit states and reviewed ledger adjustments, never by editing posted entries.

### Calling and destination controls
- Enforce per-account, per-destination and global concurrency/velocity limits.
- Validate destination format and route eligibility server-side; maintain an approved destination/rate table.
- Apply maximum call duration, maximum daily spend and reservation caps.
- Detect unusual bursts, repeated unanswered calls, rapid destination rotation and unexpected spend changes.
- Use provider-side fraud controls where available and reconcile provider call-detail records.
- Keep emergency calling and regulated service obligations out of scope until reviewed with the relevant licensed operator and counsel.

### Messaging and platform abuse
- Rate-limit message sends and new conversations.
- Add user reporting, blocking and moderation escalation.
- Prevent bulk unsolicited messaging and protect account discovery endpoints.
- Avoid storing message contents in fraud telemetry unless strictly necessary and legally approved.

### Provider callbacks and APIs
- Verify signatures against the exact raw body using provider-specific adapters.
- Validate provider account, event identity, timestamps and call/payment mapping.
- Apply unique event constraints, replay protection, bounded retries and dead-letter review.
- Use strict timeouts, circuit breakers and request quotas; fail closed for financial actions.

## Risk response ladder

1. Allow: normal behavior within approved limits.
2. Observe: record a minimized risk event for trend analysis.
3. Step up: require re-authentication or additional verification.
4. Limit: temporarily lower spend, concurrency or destination capability.
5. Hold: pause a sensitive transaction pending provider confirmation or review.
6. Suspend: restrict an account only under a documented policy with an appeal path.
7. Escalate: send suspected fraud, payment disputes or telecom abuse to trained reviewers and the relevant provider.

A risk score must never directly create a debit, refund, permanent ban or KYC rejection without a separately approved decision process.

## Audit, privacy and fairness

- Record rule ID/version, event time, affected internal account/call/payment IDs, action, reason category and reviewer decision.
- Do not log passwords, access tokens, OTPs, raw card data, full KYC documents or full destination numbers in general application logs.
- Restrict detailed fraud signals to least-privilege staff; audit every access and manual override.
- Define retention periods and deletion/legal-hold rules before collecting device or network identifiers.
- Test detection quality for false positives and false negatives; review appeal outcomes and disparate impact.
- Provide a clear support route and an explanation category that does not disclose exploitable thresholds.
- Require two-person approval for exceptional high-impact actions such as permanent closure or manual financial adjustments.

## Monitoring and incident response

Alert on:
- sudden spend or call-volume spikes;
- repeated failed authentication or OTP requests;
- high rates of provider signature failures or duplicate callbacks;
- ledger reconciliation exceptions and reservation/settlement mismatches;
- abnormal destination concentration or call duration patterns;
- unusual admin access, permission changes or repeated manual overrides.

For an incident: preserve relevant evidence, contain the affected capability, notify the provider where appropriate, assess customer impact, follow legal notification obligations, document the decision and verify recovery. Do not silently delete records or automatically reverse ledger entries.

## Production acceptance gates

Before activation, define and approve actual thresholds using provider route capabilities, expected traffic, customer disclosures and operational staffing. Implement monitoring, alert delivery, case management, appeal workflow, role controls, audit retention and incident runbooks. Validate rules against representative data and measure false-positive rates.

This document does not activate fraud controls. It must not be represented as a live fraud detection system, and it must not be connected to YSCMT's existing Student Portal, Revenue database or Paystack webhook. Live thresholds and account restrictions require explicit product/legal approval.
