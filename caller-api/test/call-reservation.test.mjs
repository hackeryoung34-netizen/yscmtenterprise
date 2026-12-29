import test from "node:test";
import assert from "node:assert/strict";
import {
  validateCallReservation, planReservationTransition, planFailedCallRelease
} from "../src/call-reservation.mjs";

const pending = Object.freeze({
  reservationId: "reserve_001",
  callId: "call_001",
  accountId: "acct_001",
  currency: "NGN",
  amountMinor: 5000,
  status: "pending",
  idempotencyKey: "reservation-request-001"
});
const reserved = Object.freeze({ ...pending, status: "reserved" });

test("validates a server-created NGN reservation", () => {
  assert.deepEqual(validateCallReservation(pending), { valid: true });
});

test("rejects malformed identifiers, status, currency and amounts", () => {
  for (const reservation of [
    { ...pending, reservationId: "x" },
    { ...pending, status: "unknown" },
    { ...pending, currency: "USD" },
    { ...pending, amountMinor: -1 },
    { ...pending, amountMinor: 1.2 },
    { ...pending, idempotencyKey: "short" }
  ]) {
    assert.equal(validateCallReservation(reservation).valid, false);
  }
});

test("plans reserve exactly once from pending state", () => {
  const result = planReservationTransition({ reservation: pending, action: "reserve" });
  assert.equal(result.accepted, true);
  assert.equal(result.nextStatus, "reserved");
  assert.equal(result.debitAvailableMinor, 5000);
  assert.equal(result.creditReservedMinor, 5000);
  assert.equal(planReservationTransition({ reservation: reserved, action: "reserve" }).accepted, false);
});

test("plans settlement and releases only unused reserved amount", () => {
  const result = planReservationTransition({
    reservation: reserved, action: "settle", actualChargeMinor: 1750
  });
  assert.equal(result.accepted, true);
  assert.equal(result.chargeMinor, 1750);
  assert.equal(result.releaseMinor, 3250);
  assert.equal(result.debitReservedMinor, 5000);
  assert.equal(result.creditCallCostMinor, 1750);
  assert.equal(result.creditAvailableMinor, 3250);
});

test("rejects settlement above reserved maximum and invalid amounts", () => {
  assert.equal(planReservationTransition({
    reservation: reserved, action: "settle", actualChargeMinor: 5001
  }).reason, "CHARGE_EXCEEDS_RESERVATION");
  assert.equal(planReservationTransition({
    reservation: reserved, action: "settle", actualChargeMinor: -1
  }).reason, "INVALID_ACTUAL_CHARGE");
});

test("plans full release after verified provider failure only", () => {
  assert.equal(planFailedCallRelease({
    reservation: reserved, providerFailureVerified: false
  }).reason, "PROVIDER_FAILURE_NOT_VERIFIED");
  const result = planFailedCallRelease({
    reservation: reserved, providerFailureVerified: true
  });
  assert.equal(result.accepted, true);
  assert.equal(result.nextStatus, "released");
  assert.equal(result.releaseMinor, 5000);
});

test("prevents duplicate release, settlement or terminal-state replay", () => {
  const released = { ...reserved, status: "released" };
  const settled = { ...reserved, status: "settled" };
  assert.equal(planReservationTransition({ reservation: released, action: "release" }).reason,
    "RESERVATION_ALREADY_FINAL");
  assert.equal(planReservationTransition({ reservation: settled, action: "settle", actualChargeMinor: 1 }).reason,
    "RESERVATION_ALREADY_FINAL");
});

test("unknown actions fail closed and inputs remain unchanged", () => {
  const before = structuredClone(reserved);
  assert.equal(planReservationTransition({
    reservation: reserved, action: "refund"
  }).reason, "UNSUPPORTED_RESERVATION_ACTION");
  assert.deepEqual(reserved, before);
});
