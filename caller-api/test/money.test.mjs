import test from "node:test";
import assert from "node:assert/strict";
import { assertMinorUnits, addMinorUnits, canCoverCharge } from "../src/money.mjs";

test("accepts non-negative integer kobo", () => {
  assert.equal(assertMinorUnits(12500), 12500);
  assert.equal(assertMinorUnits(0), 0);
});

test("rejects decimals, negative values, strings and unsafe integers", () => {
  for (const value of [1.5, -1, "100", Number.MAX_SAFE_INTEGER + 1, NaN]) {
    assert.throws(() => assertMinorUnits(value));
  }
});

test("adds integer kobo without floating point", () => {
  assert.equal(addMinorUnits(100, 25), 125);
});

test("rejects totals outside the safe integer range", () => {
  assert.throws(() => addMinorUnits(Number.MAX_SAFE_INTEGER, 1), RangeError);
});

test("checks affordability without changing balances", () => {
  assert.equal(canCoverCharge(1000, 900), true);
  assert.equal(canCoverCharge(899, 900), false);
});
