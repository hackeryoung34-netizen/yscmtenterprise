import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { makeIdentityAssertion, makeAccountAssertion } = require("../../api/_lib/caller-context.js");
const KEY = "b".repeat(64);
const ISSUER = "https://auth.caller.example";
const SUBJECT = "caller-user-123";
const ACCOUNT_ID = "10000000-0000-4000-8000-000000000001";

test("CALLER identity assertion is HMAC-signed and expires in 60 seconds", () => {
  process.env.CALLER_CONTEXT_HMAC_SECRET = KEY;
  const now = 1_800_000_000;
  const result = makeIdentityAssertion({ issuer: ISSUER, subject: SUBJECT, now });
  assert.equal(result.expiresAt, now + 60);
  assert.equal(result.payload, `identity|${ISSUER}|${SUBJECT}|${now + 60}`);
  const expected = createHmac("sha256", Buffer.from(KEY, "hex")).update(result.payload, "utf8").digest("hex");
  assert.equal(result.signature, expected);
});

test("CALLER account assertion binds UUID, issuer, subject and expiry", () => {
  process.env.CALLER_CONTEXT_HMAC_SECRET = KEY;
  const now = 1_800_000_000;
  const result = makeAccountAssertion({ accountId: ACCOUNT_ID, issuer: ISSUER, subject: SUBJECT, now });
  assert.equal(result.payload, `account|${ACCOUNT_ID}|${ISSUER}|${SUBJECT}|${now + 60}`);
  assert.equal(result.expiresAt, now + 60);
});

test("CALLER signing fails closed for missing or malformed secrets", () => {
  delete process.env.CALLER_CONTEXT_HMAC_SECRET;
  assert.throws(() => makeIdentityAssertion({ issuer: ISSUER, subject: SUBJECT }), { code: "CALLER_CONTEXT_NOT_CONFIGURED" });
  process.env.CALLER_CONTEXT_HMAC_SECRET = "b".repeat(63);
  assert.throws(() => makeIdentityAssertion({ issuer: ISSUER, subject: SUBJECT }), { code: "CALLER_CONTEXT_NOT_CONFIGURED" });
  process.env.CALLER_CONTEXT_HMAC_SECRET = KEY;
});

test("CALLER assertion rejects delimiter injection and malformed account IDs", () => {
  process.env.CALLER_CONTEXT_HMAC_SECRET = KEY;
  assert.throws(() => makeIdentityAssertion({ issuer: ISSUER, subject: "user|forged" }));
  assert.throws(() => makeIdentityAssertion({ issuer: "https://auth.example\\n", subject: SUBJECT }));
  assert.throws(() => makeAccountAssertion({ accountId: "not-a-uuid", issuer: ISSUER, subject: SUBJECT }));
});
