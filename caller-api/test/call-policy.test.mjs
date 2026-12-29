import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCallEligibility, isValidE164 } from "../src/call-policy.mjs";

test("calling is denied by default", () => {
  assert.deepEqual(evaluateCallEligibility(), {
    allowed: false,
    reason: "CALLING_DISABLED"
  });
});

test("calling remains denied when any release condition is missing", () => {
  const base = {
    callingEnabled: true,
    accountStatus: "active",
    kycStatus: "verified",
    routeAvailable: true,
    hasSufficientBalance: true
  };
  for (const [key, value, reason] of [
    ["accountStatus", "suspended", "ACCOUNT_NOT_ACTIVE"],
    ["kycStatus", "pending", "KYC_NOT_VERIFIED"],
    ["routeAvailable", false, "ROUTE_UNAVAILABLE"],
    ["hasSufficientBalance", false, "INSUFFICIENT_BALANCE"]
  ]) {
    assert.deepEqual(evaluateCallEligibility({ ...base, [key]: value }), {
      allowed: false,
      reason
    });
  }
});

test("eligibility only passes when every gate is explicitly satisfied", () => {
  assert.deepEqual(evaluateCallEligibility({
    callingEnabled: true,
    accountStatus: "active",
    kycStatus: "verified",
    routeAvailable: true,
    hasSufficientBalance: true
  }), { allowed: true, reason: "ELIGIBLE" });
});

test("E.164 validation accepts international format", () => {
  assert.equal(isValidE164("+2348012345678"), true);
});

test("E.164 validation rejects local, malformed and overlong numbers", () => {
  for (const value of ["08012345678", "2348012345678", "+0123456789", "+123", "+1234567890123456", null]) {
    assert.equal(isValidE164(value), false);
  }
});
