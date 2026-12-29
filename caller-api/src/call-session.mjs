import { assertMinorUnits } from "./money.mjs";

const STATES = new Set([
  "quoted", "funds_reserved", "provider_requested", "ringing",
  "in_progress", "completed", "failed", "cancelled"
]);

const TRANSITIONS = Object.freeze({
  quoted: new Set(["funds_reserved", "cancelled", "failed"]),
  funds_reserved: new Set(["provider_requested", "cancelled", "failed"]),
  provider_requested: new Set(["ringing", "in_progress", "completed", "failed", "cancelled"]),
  ringing: new Set(["in_progress", "completed", "failed", "cancelled"]),
  in_progress: new Set(["completed", "failed"]),
  completed: new Set(),
  failed: new Set(),
  cancelled: new Set()
});

/**
 * Validates a server-generated quote envelope. It does not calculate tariffs,
 * reserve funds, contact a provider, or persist a call.
 */
export function validateCallQuote(quote, nowMs = Date.now()) {
  if (!quote || typeof quote !== "object") throw new TypeError("quote is required");
  if (typeof quote.quoteId !== "string" || !quote.quoteId.trim()) {
    throw new TypeError("quoteId is required");
  }
  if (typeof quote.accountId !== "string" || !quote.accountId.trim()) {
    throw new TypeError("accountId is required");
  }
  if (typeof quote.destination !== "string" || !/^\+[1-9][0-9]{7,14}$/.test(quote.destination)) {
    throw new TypeError("destination must be a valid E.164 number");
  }
  if (quote.currency !== "NGN") throw new TypeError("only NGN quotes are supported");
  assertMinorUnits(quote.maximumChargeMinor, "maximumChargeMinor");
  if (quote.maximumChargeMinor === 0) throw new RangeError("maximumChargeMinor must be greater than zero");
  if (!Number.isSafeInteger(quote.expiresAtMs) || quote.expiresAtMs <= nowMs) {
    throw new RangeError("quote must have a future expiry");
  }
  return Object.freeze({
    quoteId: quote.quoteId,
    accountId: quote.accountId,
    destination: quote.destination,
    currency: "NGN",
    maximumChargeMinor: quote.maximumChargeMinor,
    expiresAtMs: quote.expiresAtMs
  });
}

/** Build an immutable intent only after a caller has validated quote ownership and eligibility. */
export function createCallSessionIntent({ quote, idempotencyKey, nowMs = Date.now() }) {
  const safeQuote = validateCallQuote(quote, nowMs);
  if (typeof idempotencyKey !== "string" || idempotencyKey.trim().length < 16 || idempotencyKey.length > 128) {
    throw new TypeError("idempotencyKey must contain 16 to 128 characters");
  }
  return Object.freeze({
    callId: null,
    quoteId: safeQuote.quoteId,
    accountId: safeQuote.accountId,
    destination: safeQuote.destination,
    currency: safeQuote.currency,
    reservedMaximumMinor: safeQuote.maximumChargeMinor,
    state: "quoted",
    idempotencyKey,
    createdAtMs: nowMs
  });
}

/** Pure transition guard. Persist transitions atomically in a trusted server transaction. */
export function transitionCallSession(session, nextState, { nowMs = Date.now(), actor = "system" } = {}) {
  if (!session || !STATES.has(session.state)) throw new TypeError("session has an invalid state");
  if (!STATES.has(nextState)) throw new TypeError("nextState is invalid");
  if (!TRANSITIONS[session.state].has(nextState)) {
    throw new Error(`invalid call transition: ${session.state} -> ${nextState}`);
  }
  if (!Number.isSafeInteger(nowMs) || nowMs < session.createdAtMs) {
    throw new RangeError("transition time is invalid");
  }
  if (typeof actor !== "string" || !actor.trim()) throw new TypeError("actor is required");
  return Object.freeze({
    ...session,
    state: nextState,
    updatedAtMs: nowMs,
    lastTransitionActor: actor
  });
}

/**
 * Calculates a capped usage charge using trusted server/provider duration and
 * a server-calculated per-minute rate. Billing rounds any started minute up.
 */
export function calculateCallCharge({ durationSeconds, ratePerMinuteMinor, reservedMaximumMinor }) {
  if (!Number.isSafeInteger(durationSeconds) || durationSeconds < 0) {
    throw new TypeError("durationSeconds must be a non-negative integer");
  }
  assertMinorUnits(ratePerMinuteMinor, "ratePerMinuteMinor");
  assertMinorUnits(reservedMaximumMinor, "reservedMaximumMinor");
  if (ratePerMinuteMinor === 0) throw new RangeError("ratePerMinuteMinor must be greater than zero");
  const billableMinutes = Math.ceil(durationSeconds / 60);
  const rawCharge = billableMinutes * ratePerMinuteMinor;
  if (!Number.isSafeInteger(rawCharge)) throw new RangeError("calculated charge exceeds safe integer range");
  if (rawCharge > reservedMaximumMinor) {
    throw new RangeError("calculated charge exceeds reserved maximum; require exception review");
  }
  return Object.freeze({
    durationSeconds,
    billableMinutes,
    chargeMinor: rawCharge,
    releaseMinor: reservedMaximumMinor - rawCharge
  });
}
