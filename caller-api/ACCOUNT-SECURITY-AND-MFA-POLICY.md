# YSCMT CALLER account security, OTP and multi-factor authentication policy

**Status:** Pre-launch security design only. No live CALLER authentication service, OTP sender, MFA enrollment, recovery workflow, session store or security monitoring is connected. This policy does not activate registration, login or account verification.

## 1. Security objectives

Protect customer accounts, call permissions, wallet value, personal data and administrative functions against account takeover, credential theft, social engineering, SIM-swap attacks and unauthorized recovery.

Apply:
- least privilege and deny-by-default access;
- independent identity verification and resource authorization;
- phishing-resistant authentication where supported;
- step-up verification for high-risk actions;
- safe recovery that is not weaker than normal login;
- privacy-preserving responses and minimal security telemetry;
- auditable, reversible security administration.

Authentication proves control of an account credential or factor. It does not, by itself, prove legal identity, ownership of a phone number, KYC completion or authorization to spend funds.

## 2. Authentication service boundary

The current integration design delegates credential storage, password hashing, sign-in, email verification, recovery and session issuance to a dedicated YSCMT CALLER authentication service. Before production, confirm the selected Neon Managed Better Auth configuration and its supported MFA mechanisms against current vendor documentation.

- Use a dedicated CALLER auth tenant/project and trusted origins. Never reuse Student Portal or Revenue authentication.
- Keep signing keys, database credentials, API secrets and provider credentials server-side only.
- Use TLS for all authentication and callback traffic.
- Verify access tokens server-side with an allowlisted algorithm, expected issuer and audience, key rotation support, expiry checks and strict token-size limits.
- Treat a verified token as identity only. Load account status, role, verification state and resource ownership from trusted server data on every protected operation.
- Never accept roles, account status, KYC status, wallet balance, phone ownership or MFA state from client request fields.
- Fail closed if keys, issuer, audience, account status or authentication dependencies cannot be verified.
- Do not log passwords, OTP values, recovery codes, access/refresh tokens, session cookies or raw authorization headers.

The existing token-verifier helper is a code-level integration component only. Its real issuer, JWKS, token format, rotation behavior and compatibility must be verified against a provisioned dedicated auth instance before relying on it in production.

## 3. Password and sign-in safeguards

Where passwords are enabled, use the managed authentication service's current, reviewed password hashing and credential protections. Do not implement custom password storage in the CALLER API.

- Require long passphrases and block common, compromised and context-specific passwords where the provider supports it.
- Permit password managers, autofill and paste; do not impose arbitrary composition rules that encourage weak predictable passwords.
- Rate-limit sign-in attempts with layered account, network and risk controls. Avoid permanent lockout that attackers can trigger against another user.
- Use generic public error messages so login and recovery endpoints do not reveal whether an email address or phone number has an account.
- Notify users of important account-security events without including secrets.
- Offer session review and revocation where supported.
- Require re-authentication or step-up verification before changing credentials, recovery contacts, MFA settings or other sensitive account settings.

## 4. OTP delivery and verification

OTP may be used for contact-channel verification or a documented step-up flow. It must not be treated as proof of legal identity or as a universally secure second factor.

- Generate codes with a cryptographically secure random source in the trusted authentication service.
- Use short expiry, single use, purpose binding and server-side attempt limits. Invalidate a code after successful use, expiry, replacement or recovery cancellation.
- Bind each challenge to the intended account, action and destination. A code for sign-in must not authorize a wallet withdrawal, number transfer or credential change.
- Rate-limit code creation and verification by account, destination and other proportionate abuse signals. Apply resend cooldowns and escalating abuse controls.
- Do not reveal whether a destination is registered. Mask the destination in the interface and never include the code in logs, analytics, URLs or support tickets.
- Protect delivery callbacks and provider responses with provider-specific authentication and replay protection.
- Provide a safe alternative when delivery fails; do not lower the security requirement for a high-risk action merely because OTP delivery is inconvenient.
- Treat SMS and voice-delivered codes as vulnerable to SIM swap, number recycling, interception and social engineering. Do not use them as the only protection for privileged accounts or high-value financial actions.

## 5. Multi-factor authentication

Offer MFA according to the actual capabilities of the selected managed authentication service and the supported client platforms. Prefer phishing-resistant passkeys or hardware-backed security keys where supported; use authenticator-based time-based codes as an alternative where appropriate. SMS OTP may be offered only as a lower-assurance recovery or contact-verification channel after risk review, not as the preferred protection for administrators.

- Require MFA for all privileged staff and administrators before any administrative console is enabled.
- Require step-up authentication for high-risk actions such as changing recovery contacts, disabling MFA, adding a new device for privileged access, initiating a payout or changing number ownership.
- Encourage or require MFA for customer accounts before enabling wallet withdrawals or other high-impact features, subject to a reviewed usability and recovery design.
- Store MFA enrollment state and factor identifiers in trusted server-side records. Never trust a client-supplied `mfaEnabled` flag.
- Protect enrollment with recent authentication; show clear setup and confirmation steps.
- Do not expose reusable shared secrets after enrollment. Display recovery codes only once, store only protected verifiers, and rotate them when regenerated.
- Notify the account owner when MFA is enrolled, removed, reset or replaced.
- Make factor removal and replacement auditable and subject to stronger verification than ordinary profile edits.

## 6. Recovery and lost-device handling

Account recovery is a high-risk security workflow. It must not become a bypass around MFA, KYC or financial controls.

- Use only the managed provider's documented recovery mechanism after reviewing its token expiry, single-use behavior, delivery security and session effects.
- Require strong proof appropriate to the account and risk. Access to an email inbox or phone number alone may be insufficient for a privileged or wallet-enabled account.
- Apply a cooling-off period or temporary restrictions after recovery-contact changes or high-risk recovery where justified by a documented threat assessment.
- Notify existing verified channels of recovery requests and completed sensitive changes where safe and lawful.
- Revoke existing sessions and refresh tokens when compromise is suspected, credentials are reset or recovery completes, according to the provider's supported controls.
- Do not allow support staff to request passwords, OTPs, recovery codes or remote access to a customer's device.
- Provide a documented manual-review and appeal route. Require dual control for exceptional administrator recovery and record the evidence reference, reviewer and reason.
- Do not restore wallet withdrawal, number transfer or other high-risk privileges until the required step-up checks and any applicable review are complete.

## 7. Session, device and token security

- Use short-lived access tokens and provider-supported refresh-token rotation and revocation.
- Protect browser sessions with secure, HttpOnly and appropriate SameSite cookie settings when cookies are used; protect mobile tokens using platform-secure storage.
- Never place bearer tokens in query strings, deep links, analytics, crash reports or application logs.
- Validate redirect and deep-link destinations against explicit allowlists to prevent open redirects and credential leakage.
- Revoke sessions after password reset, suspected compromise, account suspension and relevant MFA/recovery changes.
- Provide a way to view and revoke active sessions where supported; show only limited device/network details needed for recognition.
- Do not fingerprint users invasively or retain precise location as a default authentication signal.
- Use CSRF protection for cookie-authenticated state-changing requests and origin checks where appropriate.
- Apply request size limits, timeouts and rate limits to authentication endpoints.

## 8. Sensitive action authorization

Authentication and MFA do not replace action-specific authorization. Before any sensitive operation, the API must independently check:

- authenticated account identity and active account status;
- server-loaded ownership and role;
- KYC or number eligibility only where a documented requirement applies;
- recent step-up authentication bound to the exact action and a short validity window;
- action-specific limits, idempotency and fraud controls;
- audit requirements and any required second-person approval.

Examples include wallet withdrawals, changing payout details, number assignment/porting, disabling MFA, admin role changes, refunds and financial adjustments. A successful login must never be treated as automatic permission for these operations.

## 9. Administrative access and staff controls

- Keep administrative identities separate from ordinary customer role claims; grant roles only through a controlled server-side process.
- Require MFA and least-privilege named accounts for every staff member.
- Do not share administrator credentials or use a shared super-admin login for routine work.
- Use time-bounded, approved elevation for exceptional operations and require a second reviewer for high-impact financial, KYC or number lifecycle changes.
- Audit privileged sign-ins, failed MFA, role changes, exports, KYC access, manual overrides and recovery actions.
- Remove staff access promptly when duties change or access is no longer required.
- Do not expose internal risk thresholds or detailed authentication failure signals to public clients.

## 10. Abuse monitoring and incident response

Monitor proportionate security events such as repeated failed sign-ins, OTP flooding, suspicious recovery, new privileged sessions, unusual token use and rapid changes to account recovery details. Minimize retained network/device data, restrict access and define a reviewed retention period.

On suspected account takeover:
1. Preserve relevant, minimized audit evidence.
2. Revoke or suspend affected sessions and credentials using the approved provider workflow.
3. Temporarily restrict high-risk actions where justified; do not silently debit or confiscate funds.
4. Notify the user through a previously verified channel where safe.
5. Review recent calls, payment events, number changes and account recovery actions.
6. Restore access only after identity and authorization checks are complete.
7. Record the incident, actions, reviewer and customer resolution.

Do not automatically ban, debit, refund or reject KYC solely on an unreviewed risk score.

## 11. Testing and launch gates

Before customer authentication or MFA can be enabled, complete:

1. Dedicated CALLER authentication tenant and production origin review.
2. Verification of issuer, audience, JWKS, signature algorithm, key rotation, expiry and revocation behavior.
3. Tested registration, sign-in, email verification, recovery, logout and session revocation.
4. MFA enrollment, challenge, backup/recovery, factor replacement and lost-device tests.
5. OTP expiry, replay, brute-force, resend abuse, enumeration and delivery-failure tests.
6. Authorization tests for account mismatch, suspended users, role escalation and cross-account resource access.
7. Step-up verification tests for wallet, payout, KYC, number and administrative operations.
8. Secure logging, rate limiting, monitoring, incident response and privacy-retention review.
9. Independent security review and explicit business approval before live activation.

## 12. System separation and current status

This policy does not create users, send OTPs, enroll MFA, change passwords, provision an auth project, configure secrets or enable production access. Any implementation must remain within the dedicated YSCMT CALLER boundary. Do not modify or reuse YSCMT's Student Portal, Revenue, Social, existing Paystack webhook, databases, authentication settings or production routes.

**No live account-security feature is activated by adding this document.**
