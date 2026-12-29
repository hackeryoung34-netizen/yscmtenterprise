import test from "node:test";
import assert from "node:assert/strict";
import { reconcileSettlements } from "../src/payments/reconciliation.mjs";

const provider = (reference, amountMinor = 5000, eventId = "provider-event-0001") => ({
  reference, amountMinor, eventId, currency: "NGN", status: "success"
});
const ledger = (reference, amountMinor = 5000, journalId = "journal-entry-0001") => ({
  reference, amountMinor, journalId, currency: "NGN"
});

test("matches provider settlements and ledger credits by reference and kobo amount", () => {
  const result = reconcileSettlements({
    providerSettlements: [provider("topup-ref-000001")],
    ledgerCredits: [ledger("topup-ref-000001")]
  });
  assert.equal(result.ok, true);
  assert.equal(result.matchedCount, 1);
  assert.equal(result.exceptionCount, 0);
});

test("reports a provider settlement missing from the ledger", () => {
  const result = reconcileSettlements({
    providerSettlements: [provider("topup-ref-000001")], ledgerCredits: []
  });
  assert.equal(result.exceptions[0].reason, "PROVIDER_SETTLEMENT_WITHOUT_LEDGER_CREDIT");
});

test("reports a ledger credit with no provider settlement", () => {
  const result = reconcileSettlements({
    providerSettlements: [], ledgerCredits: [ledger("topup-ref-000001")]
  });
  assert.equal(result.exceptions[0].reason, "LEDGER_CREDIT_WITHOUT_PROVIDER_SETTLEMENT");
});

test("reports amount mismatches without changing either record", () => {
  const result = reconcileSettlements({
    providerSettlements: [provider("topup-ref-000001", 5000)],
    ledgerCredits: [ledger("topup-ref-000001", 4900)]
  });
  assert.equal(result.exceptions[0].reason, "SETTLEMENT_LEDGER_AMOUNT_MISMATCH");
  assert.equal(result.exceptions[0].providerAmountMinor, 5000);
  assert.equal(result.exceptions[0].ledgerAmountMinor, 4900);
});

test("flags duplicate provider settlements and duplicate ledger credits", () => {
  const result = reconcileSettlements({
    providerSettlements: [
      provider("topup-ref-000001", 5000, "provider-event-0001"),
      provider("topup-ref-000001", 5000, "provider-event-0002")
    ],
    ledgerCredits: [
      ledger("topup-ref-000002", 5000, "journal-entry-0001"),
      ledger("topup-ref-000002", 5000, "journal-entry-0002")
    ]
  });
  assert.deepEqual(result.exceptions.map(x => x.reason), [
    "DUPLICATE_PROVIDER_SETTLEMENT", "DUPLICATE_LEDGER_CREDIT"
  ]);
});

test("rejects malformed or unsafe source records", () => {
  assert.equal(reconcileSettlements({ providerSettlements: {}, ledgerCredits: [] }).reason, "INVALID_RECONCILIATION_INPUT");
  assert.equal(reconcileSettlements({
    providerSettlements: [provider("topup-ref-000001", 1.5)], ledgerCredits: []
  }).reason, "INVALID_PROVIDER_SETTLEMENT_AMOUNT");
  assert.equal(reconcileSettlements({
    providerSettlements: [], ledgerCredits: [ledger("topup-ref-000001", -1)]
  }).reason, "INVALID_LEDGER_CREDIT_AMOUNT");
});

test("returns stable reference ordering and does not mutate inputs", () => {
  const p = [provider("topup-ref-000002"), provider("topup-ref-000001")];
  const l = [ledger("topup-ref-000001"), ledger("topup-ref-000002")];
  const before = structuredClone({ p, l });
  const result = reconcileSettlements({ providerSettlements: p, ledgerCredits: l });
  assert.deepEqual(result.matched.map(x => x.reference), ["topup-ref-000001", "topup-ref-000002"]);
  assert.deepEqual({ p, l }, before);
});
