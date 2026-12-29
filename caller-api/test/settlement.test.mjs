import test from "node:test";
import assert from "node:assert/strict";
import { validateSettledPayment, calculateRefundableMinor } from "../src/payments/settlement.mjs";

const expected = {
  reference: "yscmt-topup-20261229-001",
  amountMinor: 275000,
  currency: "NGN",
  merchantAccountId: "yscmt-live-account"
};
const event = {
  eventId: "provider-event-000123",
  reference: expected.reference,
  amountMinor: expected.amountMinor,
  currency: "NGN",
  status: "success",
  merchantAccountId: expected.merchantAccountId
};

test("accepts an exactly matching provider-verified settlement", () => {
  const result = validateSettledPayment({ verifiedByProvider: true, event, expected });
  assert.equal(result.accepted, true);
  assert.equal(result.amountMinor, 275000);
  assert.equal(result.idempotencyKey, "payment:provider-event-000123");
});

test("rejects browser/client data without provider verification", () => {
  assert.equal(validateSettledPayment({ verifiedByProvider: false, event, expected }).reason, "PROVIDER_VERIFICATION_REQUIRED");
});

test("rejects pending, failed or reversed payment states", () => {
  for (const status of ["pending", "failed", "reversed", "processing"]) {
    assert.equal(validateSettledPayment({
      verifiedByProvider: true, event: { ...event, status }, expected
    }).reason, "PAYMENT_NOT_SETTLED");
  }
});

test("rejects mismatched reference, amount, currency and merchant", () => {
  assert.equal(validateSettledPayment({
    verifiedByProvider: true, event: { ...event, reference: "other-ref-000000" }, expected
  }).reason, "REFERENCE_MISMATCH");
  assert.equal(validateSettledPayment({
    verifiedByProvider: true, event: { ...event, amountMinor: 1 }, expected
  }).reason, "AMOUNT_MISMATCH");
  assert.equal(validateSettledPayment({
    verifiedByProvider: true, event: { ...event, currency: "USD" }, expected
  }).reason, "CURRENCY_MISMATCH");
  assert.equal(validateSettledPayment({
    verifiedByProvider: true, event: { ...event, merchantAccountId: "other-account" }, expected
  }).reason, "MERCHANT_ACCOUNT_MISMATCH");
});

test("rejects malformed event ids and invalid amounts", () => {
  assert.equal(validateSettledPayment({
    verifiedByProvider: true, event: { ...event, eventId: "x" }, expected
  }).reason, "INVALID_PROVIDER_EVENT_ID");
  assert.equal(validateSettledPayment({
    verifiedByProvider: true, event: { ...event, amountMinor: 5.5 }, expected
  }).reason, "INVALID_AMOUNT");
});

test("calculates remaining refundable amount", () => {
  assert.deepEqual(calculateRefundableMinor({ settledMinor: 10000, alreadyRefundedMinor: 2500 }), {
    valid: true, refundableMinor: 7500
  });
});

test("rejects refunds beyond settled amount", () => {
  assert.equal(calculateRefundableMinor({
    settledMinor: 10000, alreadyRefundedMinor: 10001
  }).reason, "REFUNDS_EXCEED_SETTLEMENT");
});
