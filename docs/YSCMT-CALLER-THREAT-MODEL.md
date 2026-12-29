# YSCMT CALLER security threat model

Status: initial design artifact for review; no live service or security certification is implied.

## Assets to protect

- Account credentials, verified identity and KYC state.
- Phone numbers, contacts, messages and call metadata.
- Wallet balances, immutable ledger history and payment references.
- Provider credentials, webhook signing secrets and API tokens.
- Administrative actions, fraud controls and service availability.

## Principal threats and required controls

| Threat | Required control |
|---|---|
| Account takeover | Verified auth tokens, MFA for privileged roles, session revocation, rate limits |
| IDOR / cross-account access | Server-side ownership checks on every resource and database RLS |
| Forged payment callback | Raw-body signature verification plus provider-side transaction lookup |
| Duplicate payment credit | Unique provider event/reference constraints and atomic idempotent posting |
| Concurrent spending | Atomic reservations, row locks or serializable transactions, invariant checks |
| Ledger tampering | Append-only posted journals, compensating entries, restricted DB role |
| Admin privilege escalation | Server-assigned roles, MFA, separate admin policy and audit |
| Phone/SMS abuse | Destination and velocity limits, spend caps, anomaly detection, KYC/risk gates |
| Data leakage | Data minimization, encryption, masking, strict logs and scoped access |
| Secret exposure | Server-only secret storage, rotation, least privilege, secret scanning |
| Replay attacks | Timestamp/nonce policy where supported, event uniqueness, bounded retries |
| Service/provider outage | Timeouts, circuit breakers, queue retry policy, reconciliation and incident runbooks |

## Call-flow safety requirements

A future call initiation must:
1. Authenticate the user and load account/KYC/risk state server-side.
2. Validate E.164 destination, destination eligibility, account limits and route availability.
3. Calculate the tariff on the server and return a quote with expiry.
4. Atomically reserve sufficient funds with an idempotency key before instructing a voice provider.
5. Initiate the provider call only after reservation commits.
6. Verify provider callbacks and enforce replay protection.
7. Settle actual usage using trusted provider records and post balanced ledger journals.
8. Release unused reservation or post an explicit compensating adjustment on failure.
9. Record audit/correlation identifiers without leaking secrets or full destination numbers.

## Operational readiness gates

- Document incident response, security contact and breach escalation.
- Configure monitoring for unusual spend, failed authentication, callback signature failures and ledger exceptions.
- Establish backups and perform restore drills.
- Perform dependency, static analysis, secret scanning, API security and penetration testing.
- Review data protection, telecom licensing/operator arrangements and customer disclosures with qualified professionals.
- Do not claim encryption, MFA, compliance, uptime or security certification until implemented and independently verified.

No controls in this document should be described as live merely because they are specified here.
