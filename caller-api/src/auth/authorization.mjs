const ACCOUNT_STATUSES = new Set(["active", "restricted", "suspended"]);
const ROLES = new Set(["user", "support", "admin", "super_admin"]);

/**
 * Fail-closed account authorization rules.
 * Identity must already have been verified by the authentication layer.
 */
export function authorizeAccount({ identity, account, allowedStatuses = ["active"] }) {
  if (!identity || typeof identity.userId !== "string" || !identity.userId) {
    return Object.freeze({ allowed: false, reason: "UNAUTHENTICATED" });
  }

  if (!account || typeof account.id !== "string" || account.id !== identity.userId) {
    return Object.freeze({ allowed: false, reason: "ACCOUNT_MISMATCH" });
  }

  if (!ACCOUNT_STATUSES.has(account.status) || !allowedStatuses.includes(account.status)) {
    return Object.freeze({ allowed: false, reason: "ACCOUNT_NOT_ACTIVE" });
  }

  return Object.freeze({ allowed: true, userId: identity.userId });
}

/** Enforces least-privilege role checks; roles must come from trusted server data. */
export function authorizeRole({ identity, account, allowedRoles }) {
  const accountCheck = authorizeAccount({ identity, account });
  if (!accountCheck.allowed) return accountCheck;

  if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) {
    return Object.freeze({ allowed: false, reason: "ROLE_POLICY_INVALID" });
  }

  const role = account.role;
  if (!ROLES.has(role) || !allowedRoles.includes(role)) {
    return Object.freeze({ allowed: false, reason: "INSUFFICIENT_ROLE" });
  }

  return Object.freeze({ allowed: true, userId: identity.userId, role });
}

/** Prevents users from reading or mutating another user's records by default. */
export function authorizeResourceOwner({ identity, resourceOwnerId }) {
  if (!identity || typeof identity.userId !== "string" || !identity.userId) {
    return Object.freeze({ allowed: false, reason: "UNAUTHENTICATED" });
  }

  if (typeof resourceOwnerId !== "string" || resourceOwnerId !== identity.userId) {
    return Object.freeze({ allowed: false, reason: "RESOURCE_FORBIDDEN" });
  }

  return Object.freeze({ allowed: true, userId: identity.userId });
}
