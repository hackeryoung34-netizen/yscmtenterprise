# Voice provider adapter boundary

Status: provider-neutral integration contract only. No provider is selected, no SDK is installed, no credentials are stored, and no calls are routed.

## Adapter responsibilities

A future provider-specific adapter must:
- Verify the provider signature against the exact raw HTTP request bytes using the provider's current documented algorithm.
- Enforce timestamp/replay windows where the provider supports them.
- Verify the webhook belongs to the expected provider account/project.
- Fetch authoritative call details from the provider API when callback data is insufficient or financially material.
- Normalize provider-specific statuses into the internal event vocabulary.
- Never trust client-provided provider IDs, call status, duration, destination, or charges.
- Return a normalized event only after successful verification.

The domain normalizer's `signatureVerified` and `providerAccountVerified` flags are trusted internal adapter outputs, not request fields. Route handlers must never copy these flags from HTTP body, headers supplied by an untrusted client, or query parameters.

## Internal event vocabulary

- `initiated` -> `provider_requested`
- `ringing` -> `ringing`
- `answered` -> `in_progress`
- `completed` -> `completed` (requires non-negative integer duration)
- `busy`, `failed`, `no_answer` -> `failed`
- `cancelled` -> `cancelled`

Unknown statuses are rejected, not guessed. Each provider event receives a deterministic idempotency key based on its provider event ID.

## Webhook processing requirements

1. Capture raw body before JSON parsing if required by provider signature scheme.
2. Verify signature, timestamp and provider account before trusting event fields.
3. Persist raw event metadata securely with secrets and unnecessary personal data removed.
4. Insert provider event under a unique provider/event ID constraint.
5. Load the internal call by a server-stored provider-call mapping; never accept arbitrary client mapping.
6. Apply allowed state transition and event ordering checks in a database transaction.
7. Fetch provider call detail when duration, status or route data needs authoritative confirmation.
8. For completed calls, calculate charge using server tariff and verified duration, enforce reservation cap, and post ledger settlement/release atomically.
9. Return success only after durable acceptance; safely retry transient failures and deduplicate repeats.

## Operational safeguards

- Verify provider webhook retry and timeout behavior from official docs before implementation.
- Use a separate endpoint/secret per environment and provider account.
- Rotate signing secrets without logging them.
- Reject stale, malformed, duplicate-conflicting and out-of-order events safely.
- Alert on signature failures, unknown call IDs, duration anomalies and ledger exceptions.
- Never let a webhook directly set a wallet balance.
- Keep calling disabled until the selected provider's route, commercial terms, legal requirements and end-to-end controls are approved.

The included normalizer is a pure validation helper. It is not a cryptographic verifier, webhook endpoint, provider SDK, or production integration.
