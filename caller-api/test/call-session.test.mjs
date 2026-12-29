import test from "node:test";
import assert from "node:assert/strict";
import {
  validateCallQuote, createCallSessionIntent, transitionCallSession,
  calculateCallCharge
} from "../src/call-session.mjs";

const now = 1_800_000_000_000;
const quote = {
  quoteId: "quote_001",
  accountId: "acct_001",
  destination: "+2348012345678",
  currency: "NGN",
  maximumChargeMinor: 5000,
  expiresAtMs: now + 60_000
};

test("validates a future server-generated NGN quote", () => {
  assert.equal(validateCallQuote(quote, now).maximumChargeMinor, 5000);
});

test("rejects expired, malformed, wrong-currency and zero-value quotes", () => {
  assert.throws(() => validateCallQuote({ ...quote, expiresAtMs: now }, now), /future expiry/);
  assert.throws(() => validateCallQuote({ ...quote, destination: "08012345678" }, now), /E.164/);
  assert.throws(() => validateCallQuote({ ...quote, currency: "USD" }, now), /NGN/);
  assert.throws(() => validateCallQuote({ ...quote, maximumChargeMinor: 0 }, now), /greater than zero/);
});

test("creates a quoted intent without reserving money or contacting a provider", () => {
  const intent = createCallSessionIntent({
    quote, idempotencyKey: "caller-request-0001", nowMs: now
  });
  assert.equal(intent.state, "quoted");
  assert.equal(intent.callId, null);
  assert.equal(intent.reservedMaximumMinor, 5000);
});

test("rejects short idempotency keys", () => {
  assert.throws(() => createCallSessionIntent({
    quote, idempotencyKey: "short", nowMs: now
  }), /idempotencyKey/);
});

test("allows only explicitly defined call state transitions", () => {
  const intent = createCallSessionIntent({
    quote, idempotencyKey: "caller-request-0001", nowMs: now
  });
  const reserved = transitionCallSession(intent, "funds_reserved", { nowMs: now + 1 });
  const requested = transitionCallSession(reserved, "provider_requested", { nowMs: now + 2 });
  assert.equal(requested.state, "provider_requested");
  assert.throws(() => transitionCallSession(intent, "in_progress", { nowMs: now + 1 }), /invalid call transition/);
  assert.throws(() => transitionCallSession(requested, "quoted", { nowMs: now + 3 }), /invalid call transition/);
});

test("terminal sessions cannot transition again", () => {
  const intent = createCallSessionIntent({
    quote, idempotencyKey: "caller-request-0001", nowMs: now
  });
  const cancelled = transitionCallSession(intent, "cancelled", { nowMs: now + 1 });
  assert.throws(() => transitionCallSession(cancelled, "funds_reserved", { nowMs: now + 2 }), /invalid call transition/);
});

test("rounds started minutes up and releases unused reservation", () => {
  assert.deepEqual(calculateCallCharge({
    durationSeconds: 61, ratePerMinuteMinor: 125, reservedMaximumMinor: 500
  }), {
    durationSeconds: 61, billableMinutes: 2, chargeMinor: 250, releaseMinor: 250
  });
});

test("zero duration costs zero and charge cannot exceed reservation", () => {
  assert.equal(calculateCallCharge({
    durationSeconds: 0, ratePerMinuteMinor: 125, reservedMaximumMinor: 500
  }).chargeMinor, 0);
  assert.throws(() => calculateCallCharge({
    durationSeconds: 181, ratePerMinuteMinor: 125, reservedMaximumMinor: 300
  }), /exceeds reserved maximum/);
});

test("rejects untrusted fractional or negative billing inputs", () => {
  assert.throws(() => calculateCallCharge({
    durationSeconds: 1.5, ratePerMinuteMinor: 125, reservedMaximumMinor: 500
  }), /durationSeconds/);
  assert.throws(() => calculateCallCharge({
    durationSeconds: 10, ratePerMinuteMinor: -1, reservedMaximumMinor: 500
  }), /ratePerMinuteMinor/);
});
