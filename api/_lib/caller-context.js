const { createHmac } = require("node:crypto");

const CONTEXT_TTL_SECONDS = 60;

function getContextSecret() {
  const value = process.env.CALLER_CONTEXT_HMAC_SECRET;
  if (!value || !/^[a-f0-9]{64}$/.test(value)) {
    const error = new Error("CALLER context signing is not configured.");
    error.code = "CALLER_CONTEXT_NOT_CONFIGURED";
    throw error;
  }
  return Buffer.from(value, "hex");
}

function signPayload(payload) {
  return createHmac("sha256", getContextSecret()).update(payload, "utf8").digest("hex");
}

function makeIdentityAssertion({ issuer, subject, now = Math.floor(Date.now() / 1000) }) {
  if (!issuer || !subject || /[|\r\n]/.test(issuer) || /[|\r\n]/.test(subject)) {
    throw new Error("Invalid CALLER identity context.");
  }
  const expiresAt = now + CONTEXT_TTL_SECONDS;
  const payload = ["identity", issuer, subject, expiresAt].join("|");
  return { payload, signature: signPayload(payload), expiresAt };
}

function makeAccountAssertion({ accountId, issuer, subject, now = Math.floor(Date.now() / 1000) }) {
  if (!accountId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId) || !issuer || !subject || /[|\r\n]/.test(issuer) || /[|\r\n]/.test(subject)) {
    throw new Error("Invalid CALLER account context.");
  }
  const expiresAt = now + CONTEXT_TTL_SECONDS;
  const payload = ["account", accountId, issuer, subject, expiresAt].join("|");
  return { payload, signature: signPayload(payload), expiresAt };
}

module.exports = { makeIdentityAssertion, makeAccountAssertion };
