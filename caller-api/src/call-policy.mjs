/**
 * Local domain policy only. This module does not connect to a phone network.
 * Live calls must remain disabled until every release gate is approved.
 */
export function evaluateCallEligibility({
  callingEnabled = false,
  accountStatus = "active",
  kycStatus = "not_started",
  routeAvailable = false,
  hasSufficientBalance = false
} = {}) {
  if (callingEnabled !== true) {
    return { allowed: false, reason: "CALLING_DISABLED" };
  }
  if (accountStatus !== "active") {
    return { allowed: false, reason: "ACCOUNT_NOT_ACTIVE" };
  }
  if (kycStatus !== "verified") {
    return { allowed: false, reason: "KYC_NOT_VERIFIED" };
  }
  if (routeAvailable !== true) {
    return { allowed: false, reason: "ROUTE_UNAVAILABLE" };
  }
  if (hasSufficientBalance !== true) {
    return { allowed: false, reason: "INSUFFICIENT_BALANCE" };
  }
  return { allowed: true, reason: "ELIGIBLE" };
}

/** Validate an international E.164 number without logging or returning it. */
export function isValidE164(value) {
  return typeof value === "string" && /^\+[1-9][0-9]{7,14}$/.test(value);
}
