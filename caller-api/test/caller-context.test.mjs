import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { makeIdentityAssertion, makeAccountAssertion } = require("../../api/_lib/caller-context.js");
const KEY = "a".repeat(64);
const ISSUER = "https://caller-auth.example";
const SUBJECT = "user-subject-123";
const ACCOUNT_ID = "10000000-0000-4000-8000-000000000001";

test("identity assertion is signed and expires after 60 seconds", () => {
  process.env.CALLER_CONTEXT_HMAC_SECRET = KEY;
  const now = 1_800_000_000;
  const assertion = makeIdentityAssertion({ issuer: ISSUER, subject: SUBJECT, now });
  assert.equal(assertion.expiresAt, now + 60);
  assert.equal(assertion.payload, `identity|${ISSUER}|${SUBJECT}|${now + 60}`);
  const expected = createHmac("sha256", Buffer.from(KEY, "hex")).update(assertion.payload).digest("hex");
  assert.equal(assertion.signature, expected);
  assert.match(assertion.signature, /^[a-f0-9]{64}$/);
});

test("account assertion binds account, issuer, subject and expiry", () => {
  process.env.CALLER_CONTEXT_HMAC_SECRET = KEY;
  const now = 1_800_000_000;
  const assertion = makeAccountAssertion({ accountId: ACCOUNT_ID, issuer: ISSUER, subject: SUBJECT, now });
  assert.equal(assertion.payload, `account|${ACCOUNT_ID}|${ISSUER}|${SUBJECT}|${now + 60}`);
  assert.equal(assertion.expiresAt, now + 60);
});

test("signing fails closed when key is missing or malformed", () => {
  delete process.env.CALLER_CONTEXT_HMAC_SECRET;
  assert.throws(() => makeIdentityAssertion({ issuer: ISSUER, subject: SUBJECT }), { code: "CALLER_CONTEXT_NOT_CONFIGURED" });
  process.env.CALLER_CONTEXT_HMAC_SECRET = "a".repeat(65);
  assert.throws(() => makeIdentityAssertion({ issuer: ISSUER, subject: SUBJECT }), { code: "CALLER_CONTEXT_NOT_CONFIGURED" });
  process.env.CALLER_CONTEXT_HMAC_SECRET = KEY;
});

test("assertion payload delimiters are rejected", () => {
  assert.throws(() => makeIdentityAssertion({ issuer: ISSUER, subject: "subject|forged" }));
  assert.throws(() => makeIdentityAssertion({ issuer: "https://issuer.example\n", subject: SUBJECT }));
});

test("account IDs must be UUIDs", () => {
  assert.throws(() => makeAccountAssertion({ accountId: "not-a-uuid", issuer: ISSUER, subject: SUBJECT }));
});
