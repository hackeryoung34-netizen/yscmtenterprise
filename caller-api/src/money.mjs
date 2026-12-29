/**
 * Money helpers use integer kobo only. No floating-point wallet arithmetic.
 * These are pure helpers and do not read or mutate any account balance.
 */
export function assertMinorUnits(value, field = "amountMinor") {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${field} must be a non-negative safe integer`);
  }
  return value;
}

export function addMinorUnits(left, right) {
  assertMinorUnits(left, "left");
  assertMinorUnits(right, "right");
  const total = left + right;
  if (!Number.isSafeInteger(total)) {
    throw new RangeError("Money total exceeds the safe integer range");
  }
  return total;
}

export function canCoverCharge(availableMinor, chargeMinor) {
  assertMinorUnits(availableMinor, "availableMinor");
  assertMinorUnits(chargeMinor, "chargeMinor");
  return availableMinor >= chargeMinor;
}
