import test from "node:test";
import assert from "node:assert/strict";
import { normalizeVerifiedCallEvent } from "../src/voice-provider-events.mjs";

const base = {
  providerEventId: "event_000001",
  providerCallId: "provider-call-001",
  internalCallId: "call_0001",
  status: "ringing",
  occurredAtMs: 1_800_000_000_000
};

test("rejects events unless signature and provider account are verified", () => {
  assert.deepEqual(normalizeVerifiedCallEvent({
    signatureVerified: false, providerAccountVerified: true, event: base
  }), { accepted: false, reason: "PROVIDER_AUTHENTICATION_REQUIRED" });
});

test("normalizes an authenticated ringing event with deterministic idempotency", () => {
  const result = normalizeVerifiedCallEvent({
    signatureVerified: true, providerAccountVerified: true, event: base
  });
  assert.equal(result.accepted, true);
  assert.equal(result.nextState, "ringing");
  assert.equal(result.idempotencyKey, "voice-event:event_000001");
  assert.equal(result.durationSeconds, null);
});

test("maps provider terminal and progress statuses to internal states", () => {
  for (const [status, expected] of [
    ["initiated", "provider_requested"], ["answered", "in_progress"],
    ["completed", "completed"], ["busy", "failed"],
    ["failed", "failed"], ["no_answer", "failed"], ["cancelled", "cancelled"]
  ]) {
    const result = normalizeVerifiedCallEvent({
      signatureVerified: true, providerAccountVerified: true,
      event: { ...base, status, ...(status === "completed" ? { durationSeconds: 63 } : {}) }
    });
    assert.equal(result.nextState, expected);
  }
});

test("rejects malformed IDs, unsupported statuses and timestamps", () => {
  for (const event of [
    { ...base, providerEventId: "x" },
    { ...base, providerCallId: "" },
    { ...base, internalCallId: "" },
    { ...base, status: "mystery" },
    { ...base, occurredAtMs: 0 }
  ]) {
    assert.equal(normalizeVerifiedCallEvent({
      signatureVerified: true, providerAccountVerified: true, event
    }).accepted, false);
  }
});

test("completed events require a non-negative integer duration", () => {
  for (const durationSeconds of [undefined, -1, 1.5, "60"]) {
    const result = normalizeVerifiedCallEvent({
      signatureVerified: true, providerAccountVerified: true,
      event: { ...base, status: "completed", durationSeconds }
    });
    assert.deepEqual(result, { accepted: false, reason: "INVALID_CALL_DURATION" });
  }
});

test("does not mutate the provider event", () => {
  const event = { ...base };
  const before = structuredClone(event);
  normalizeVerifiedCallEvent({
    signatureVerified: true, providerAccountVerified: true, event
  });
  assert.deepEqual(event, before);
});
