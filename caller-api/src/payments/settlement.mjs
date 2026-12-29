import { assertMinorUnits } from "../money.mjs";

/**
 * Accepts only a normalized result produced by a trusted server-side payment
 * adapter after signature verification AND provider-side transaction lookup.
 * Never pass browser redirect/query parameters into this function.
 */
export function validateSettledPayment({ verifiedByProvider, event, expected }) {
  if (verifiedByProvider !== true) {
    return Object.freeze({ accepted: false, reason: "PROVIDER_VERIFICATION_REQUIRED" });
  }
  if (!event || !expected) {
    return Object.freeze({ accepted: false, reason: "MISSING_PAYMENT_DATA" });
  }
  if (typeof event.eventId !== "string" || event.eventId.length < 8 || event.eventId.length > 160) {
    return Object.freeze({ accepted: false, reason: "INVALID_PROVIDER_EVENT_ID" });
  }
  if (typeof event.reference !== "string" || event.reference.length < 8 || event.reference.length > 128) {
    return Object.freeze({ accepted: false, reason: "INVALID_PAYMENT_REFERENCE" });
  }
  if (event.status !== "success" && event.status !== "settled") {
    return Object.freeze({ accepted: false, reason: "PAYMENT_NOT_SETTLED" });
  }
  if (event.currency !== "NGN" || expected.currency !== "NGN") {
    return Object.freeze({ accepted: false, reason: "CURRENCY_MISMATCH" });
  }
  if (typeof expected.reference !== "string" || event.reference !== expected.reference) {
    return Object.freeze({ accepted: false, reason: "REFERENCE_MISMATCH" });
  }
  if (typeof expected.merchantAccountId !== "string" ||
      typeof event.merchantAccountId !== "string" ||
      event.merchantAccountId !== expected.merchantAccountId) {
    return Object.freeze({ accepted: false, reason: "MERCHANT_ACCOUNT_MISMATCH" });
  }

  try {
    assertMinorUnits(event.amountMinor, "event.amountMinor");
    assertMinorUnits(expected.amountMinor, "expected.amountMinor");
  } catch {
    return Object.freeze({ accepted: false, reason: "INVALID_AMOUNT" });
  }

  if (event.amountMinor === 0 || event.amountMinor !== expected.amountMinor) {
    return Object.freeze({ accepted: false, reason: "AMOUNT_MISMATCH" });
  }

  return Object.freeze({
    accepted: true,
    providerEventId: event.eventId,
    paymentReference: event.reference,
    idempotencyKey: `payment:${event.eventId}`,
    amountMinor: event.amountMinor,
    currency: "NGN",
    merchantAccountId: event.merchantAccountId
  });
}

/**
 * Computes the maximum refundable amount from trusted ledger totals.
 * Persistence, locking and concurrent-refund protection belong in the DB.
 */
export function calculateRefundableMinor({ settledMinor, alreadyRefundedMinor }) {
  try {
    assertMinorUnits(settledMinor, "settledMinor");
    assertMinorUnits(alreadyRefundedMinor, "alreadyRefundedMinor");
  } catch {
    return Object.freeze({ valid: false, reason: "INVALID_REFUND_TOTAL" });
  }
  if (alreadyRefundedMinor > settledMinor) {
    return Object.freeze({ valid: false, reason: "REFUNDS_EXCEED_SETTLEMENT" });
  }
  return Object.freeze({
    valid: true,
    refundableMinor: settledMinor - alreadyRefundedMinor
  });
}
