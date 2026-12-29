import test from "node:test";
import assert from "node:assert/strict";
import { authorizeAccount, authorizeRole, authorizeResourceOwner } from "../src/auth/authorization.mjs";

const identity = { userId: "user-123" };
const activeAccount = { id: "user-123", status: "active", role: "user" };

test("account access fails closed without verified identity", () => {
  assert.equal(authorizeAccount({ identity: null, account: activeAccount }).reason, "UNAUTHENTICATED");
});

test("account identity must match the authenticated subject", () => {
  assert.equal(authorizeAccount({ identity, account: { ...activeAccount, id: "other" } }).reason, "ACCOUNT_MISMATCH");
});

test("restricted and suspended accounts are denied by default", () => {
  for (const status of ["restricted", "suspended", "unknown"]) {
    assert.equal(authorizeAccount({ identity, account: { ...activeAccount, status } }).allowed, false);
  }
});

test("active account is allowed", () => {
  assert.deepEqual(authorizeAccount({ identity, account: activeAccount }), { allowed: true, userId: "user-123" });
});

test("role policy rejects empty or invalid role lists", () => {
  assert.equal(authorizeRole({ identity, account: activeAccount, allowedRoles: [] }).reason, "ROLE_POLICY_INVALID");
});

test("ordinary user cannot pass admin role check", () => {
  assert.equal(authorizeRole({ identity, account: activeAccount, allowedRoles: ["admin", "super_admin"] }).reason, "INSUFFICIENT_ROLE");
});

test("server-assigned admin role passes admin check", () => {
  assert.equal(authorizeRole({ identity, account: { ...activeAccount, role: "admin" }, allowedRoles: ["admin"] }).allowed, true);
});

test("resource ownership is required", () => {
  assert.equal(authorizeResourceOwner({ identity, resourceOwnerId: "someone-else" }).reason, "RESOURCE_FORBIDDEN");
  assert.equal(authorizeResourceOwner({ identity, resourceOwnerId: "user-123" }).allowed, true);
});
