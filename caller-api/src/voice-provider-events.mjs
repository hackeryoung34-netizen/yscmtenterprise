const STATUS_MAP = Object.freeze({
  initiated: "provider_requested",
  ringing: "ringing",
  answered: "in_progress",
  completed: "completed",
  busy: "failed",
  failed: "failed",
  no_answer: "failed",
  cancelled: "cancelled"
});

/**
 * Accepts a provider event only after a trusted provider-specific adapter has
 * verified the signature against the exact raw request body and validated the
 * provider account. This function itself does NOT verify cryptographic signatures.
 */
export function normalizeVerifiedCallEvent({ signatureVerified, providerAccountVerified, event }) {
  if (signatureVerified !== true || providerAccountVerified !== true) {
    return Object.freeze({ accepted: false, reason: "PROVIDER_AUTHENTICATION_REQUIRED" });
  }
  if (!event || typeof event !== "object") {
    return Object.freeze({ accepted: false, reason: "INVALID_EVENT" });
  }
  const { providerEventId, providerCallId, internalCallId, status, durationSeconds, occurredAtMs } = event;
  if (typeof providerEventId !== "string" || providerEventId.length < 8 || providerEventId.length > 200) {
    return Object.freeze({ accepted: false, reason: "INVALID_PROVIDER_EVENT_ID" });
  }
  if (typeof providerCallId !== "string" || providerCallId.length < 4 || providerCallId.length > 200) {
    return Object.freeze({ accepted: false, reason: "INVALID_PROVIDER_CALL_ID" });
  }
  if (typeof internalCallId !== "string" || internalCallId.length < 4 || internalCallId.length > 128) {
    return Object.freeze({ accepted: false, reason: "INVALID_INTERNAL_CALL_ID" });
  }
  if (!Object.hasOwn(STATUS_MAP, status)) {
    return Object.freeze({ accepted: false, reason: "UNSUPPORTED_PROVIDER_STATUS" });
  }
  if (!Number.isSafeInteger(occurredAtMs) || occurredAtMs <= 0) {
    return Object.freeze({ accepted: false, reason: "INVALID_EVENT_TIMESTAMP" });
  }
  if (status === "completed") {
    if (!Number.isSafeInteger(durationSeconds) || durationSeconds < 0) {
      return Object.freeze({ accepted: false, reason: "INVALID_CALL_DURATION" });
    }
  } else if (durationSeconds !== undefined && (!Number.isSafeInteger(durationSeconds) || durationSeconds < 0)) {
    return Object.freeze({ accepted: false, reason: "INVALID_CALL_DURATION" });
  }

  return Object.freeze({
    accepted: true,
    providerEventId,
    idempotencyKey: `voice-event:${providerEventId}`,
    providerCallId,
    internalCallId,
    nextState: STATUS_MAP[status],
    durationSeconds: status === "completed" ? durationSeconds : null,
    occurredAtMs
  });
}
