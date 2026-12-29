import test from "node:test";
import assert from "node:assert/strict";
import { validateJournal, buildSettledTopUpJournal } from "../src/wallet/ledger.mjs";

const balanced = [
  { accountId: "clearing:paystack", direction: "debit", amountMinor: 25000 },
  { accountId: "wallet:user-123", direction: "credit", amountMinor: 25000 }
];

test("accepts a balanced NGN journal", () => {
  assert.deepEqual(validateJournal({
    idempotencyKey: "payment-event-123456",
    currency: "NGN",
    entries: balanced
  }), { valid: true, currency: "NGN", totalMinor: 25000, entryCount: 2 });
});

test("rejects missing or short idempotency keys", () => {
  assert.equal(validateJournal({ idempotencyKey: "short", currency: "NGN", entries: balanced }).reason, "INVALID_IDEMPOTENCY_KEY");
});

test("rejects unsupported currency", () => {
  assert.equal(validateJournal({ idempotencyKey: "payment-event-123456", currency: "USD", entries: balanced }).reason, "UNSUPPORTED_CURRENCY");
});

test("rejects unbalanced journals", () => {
  const entries = [balanced[0], { ...balanced[1], amountMinor: 24999 }];
  assert.equal(validateJournal({ idempotencyKey: "payment-event-123456", currency: "NGN", entries }).reason, "UNBALANCED_JOURNAL");
});

test("rejects one-sided or oversized journals", () => {
  assert.equal(validateJournal({ idempotencyKey: "payment-event-123456", currency: "NGN", entries: [balanced[0]] }).reason, "INVALID_ENTRY_COUNT");
});

test("rejects zero, decimal, negative and unsafe amounts", () => {
  for (const amountMinor of [0, 1.2, -1, Number.MAX_SAFE_INTEGER + 1]) {
    const entries = [
      { accountId: "clearing:paystack", direction: "debit", amountMinor },
      { accountId: "wallet:user-123", direction: "credit", amountMinor }
    ];
    assert.equal(validateJournal({ idempotencyKey: "payment-event-123456", currency: "NGN", entries }).valid, false);
  }
});

test("rejects invalid account identifiers and directions", () => {
  assert.equal(validateJournal({
    idempotencyKey: "payment-event-123456",
    currency: "NGN",
    entries: [{ ...balanced[0], accountId: "?" }, balanced[1]
    ]
  }).reason, "INVALID_ACCOUNT_ID");
  assert.equal(validateJournal({
    idempotencyKey: "payment-event-123456",
    currency: "NGN",
    entries: [{ ...balanced[0], direction: "withdraw" }, balanced[1]]
  }).reason, "INVALID_DIRECTION");
});

test("builds a balanced top-up journal without persisting funds", () => {
  const journal = buildSettledTopUpJournal({
    idempotencyKey: "payment-event-123456",
    userWalletAccountId: "wallet:user-123",
    paymentClearingAccountId: "clearing:paystack",
    amountMinor: 50000
  });
  assert.equal(journal.valid, true);
  assert.equal(journal.totalMinor, 50000);
  assert.equal(Object.isFrozen(journal.entries), true);
});
