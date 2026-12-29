import { assertMinorUnits } from "./money.mjs";

const STATES = new Set(["pending", "reserved", "settled", "released", "exception"]);
const TERMINAL = new Set(["settled", "released", "exception"]);

/** Validate a server-created reservation record; this helper never changes a wallet. */
export function validateCallReservation(reservation) {
  if (!reservation || typeof reservation !== "object") {
    return Object.freeze({ valid: false, reason: "INVALID_RESERVATION" });
  }
  if (typeof reservation.reservationId !== "string" || reservation.reservationId.length < 8 ||
      reservation.reservationId.length > 160) {
    return Object.freeze({ valid: false, reason: "INVALID_RESERVATION_ID" });
  }
  if (typeof reservation.callId !== "string" || reservation.callId.length < 4 ||
      reservation.callId.length > 160) {
    return Object.freeze({ valid: false, reason: "INVALID_CALL_ID" });
  }
  if (typeof reservation.accountId !== "string" || reservation.accountId.length < 3 ||
      reservation.accountId.length > 128) {
    return Object.freeze({ valid: false, reason: "INVALID_ACCOUNT_ID" });
  }
  if (reservation.currency !== "NGN") {
    return Object.freeze({ valid: false, reason: "UNSUPPORTED_CURRENCY" });
  }
  if (!STATES.has(reservation.status)) {
    return Object.freeze({ valid: false, reason: "INVALID_RESERVATION_STATUS" });
  }
  try {
    assertMinorUnits(reservation.amountMinor, "amountMinor");
  } catch {
    return Object.freeze({ valid: false, reason: "INVALID_RESERVATION_AMOUNT" });
  }
  if (reservation.amountMinor === 0) {
    return Object.freeze({ valid: false, reason: "INVALID_RESERVATION_AMOUNT" });
  }
  if (typeof reservation.idempotencyKey !== "string" ||
      reservation.idempotencyKey.length < 16 || reservation.idempotencyKey.length > 128) {
    return Object.freeze({ valid: false, reason: "INVALID_IDEMPOTENCY_KEY" });
  }
  return Object.freeze({ valid: true });
}

/**
 * Plans a reservation transition for a trusted transactional service.
 * Callers must persist the result atomically with the wallet ledger and
 * enforce uniqueness/locking in PostgreSQL. This function moves no money.
 */
export function planReservationTransition({ reservation, action, actualChargeMinor }) {
  const validation = validateCallReservation(reservation);
  if (!validation.valid) return Object.freeze({ accepted: false, reason: validation.reason });

  if (TERMINAL.has(reservation.status)) {
    return Object.freeze({ accepted: false, reason: "RESERVATION_ALREADY_FINAL" });
  }

  if (action === "reserve") {
    if (reservation.status !== "pending") {
      return Object.freeze({ accepted: false, reason: "RESERVATION_NOT_PENDING" });
    }
    return Object.freeze({
      accepted: true,
      nextStatus: "reserved",
      reservedMinor: reservation.amountMinor,
      debitAvailableMinor: reservation.amountMinor,
      creditReservedMinor: reservation.amountMinor,
      idempotencyKey: `call-reserve:${reservation.reservationId}`
    });
  }

  if (action === "release") {
    if (reservation.status !== "reserved") {
      return Object.freeze({ accepted: false, reason: "RESERVATION_NOT_ACTIVE" });
    }
    return Object.freeze({
      accepted: true,
      nextStatus: "released",
      releaseMinor: reservation.amountMinor,
      debitReservedMinor: reservation.amountMinor,
      creditAvailableMinor: reservation.amountMinor,
      idempotencyKey: `call-release:${reservation.reservationId}`
    });
  }

  if (action === "settle") {
    if (reservation.status !== "reserved") {
      return Object.freeze({ accepted: false, reason: "RESERVATION_NOT_ACTIVE" });
    }
    try { assertMinorUnits(actualChargeMinor, "actualChargeMinor"); }
    catch {
      return Object.freeze({ accepted: false, reason: "INVALID_ACTUAL_CHARGE" });
    }
    if (actualChargeMinor > reservation.amountMinor) {
      return Object.freeze({ accepted: false, reason: "CHARGE_EXCEEDS_RESERVATION" });
    }
    return Object.freeze({
      accepted: true,
      nextStatus: "settled",
      chargeMinor: actualChargeMinor,
      releaseMinor: reservation.amountMinor - actualChargeMinor,
      debitReservedMinor: reservation.amountMinor,
      creditCallCostMinor: actualChargeMinor,
      creditAvailableMinor: reservation.amountMinor - actualChargeMinor,
      idempotencyKey: `call-settle:${reservation.reservationId}`
    });
  }

  return Object.freeze({ accepted: false, reason: "UNSUPPORTED_RESERVATION_ACTION" });
}

/** Fail closed if a provider failure tries to release an amount not currently reserved. */
export function planFailedCallRelease({ reservation, providerFailureVerified }) {
  if (providerFailureVerified !== true) {
    return Object.freeze({ accepted: false, reason: "PROVIDER_FAILURE_NOT_VERIFIED" });
  }
  return planReservationTransition({ reservation, action: "release" });
}
