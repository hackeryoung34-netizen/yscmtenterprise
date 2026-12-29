import { assertMinorUnits } from "../money.mjs";

const fail = (reason, details = {}) => Object.freeze({ ok: false, reason, ...details });

/**
 * Compares trusted provider settlement exports with trusted posted-ledger
 * top-up records. Inputs must already be normalized by server-side adapters.
 * This is a read-only pure reconciliation helper; it does not repair or post.
 */
export function reconcileSettlements({ providerSettlements, ledgerCredits }) {
  if (!Array.isArray(providerSettlements) || !Array.isArray(ledgerCredits)) {
    return fail("INVALID_RECONCILIATION_INPUT");
  }
  if (providerSettlements.length > 100000 || ledgerCredits.length > 100000) {
    return fail("RECONCILIATION_BATCH_TOO_LARGE");
  }

  const providersByReference = new Map();
  const ledgerByReference = new Map();

  for (const item of providerSettlements) {
    if (!item || typeof item.reference !== "string" || item.reference.length < 8 ||
        item.reference.length > 128 || typeof item.eventId !== "string" ||
        item.eventId.length < 8 || item.eventId.length > 160 ||
        item.currency !== "NGN" || !["success", "settled"].includes(item.status)) {
      return fail("INVALID_PROVIDER_SETTLEMENT_RECORD");
    }
    try { assertMinorUnits(item.amountMinor, "provider.amountMinor"); }
    catch { return fail("INVALID_PROVIDER_SETTLEMENT_AMOUNT"); }
    if (item.amountMinor === 0) return fail("INVALID_PROVIDER_SETTLEMENT_AMOUNT");
    const group = providersByReference.get(item.reference) ?? [];
    group.push(item);
    providersByReference.set(item.reference, group);
  }

  for (const item of ledgerCredits) {
    if (!item || typeof item.reference !== "string" || item.reference.length < 8 ||
        item.reference.length > 128 || typeof item.journalId !== "string" ||
        item.journalId.length < 8 || item.journalId.length > 160 ||
        item.currency !== "NGN") {
      return fail("INVALID_LEDGER_CREDIT_RECORD");
    }
    try { assertMinorUnits(item.amountMinor, "ledger.amountMinor"); }
    catch { return fail("INVALID_LEDGER_CREDIT_AMOUNT"); }
    if (item.amountMinor === 0) return fail("INVALID_LEDGER_CREDIT_AMOUNT");
    const group = ledgerByReference.get(item.reference) ?? [];
    group.push(item);
    ledgerByReference.set(item.reference, group);
  }

  const references = new Set([...providersByReference.keys(), ...ledgerByReference.keys()]);
  const matched = [];
  const exceptions = [];

  for (const reference of [...references].sort()) {
    const providerRows = providersByReference.get(reference) ?? [];
    const ledgerRows = ledgerByReference.get(reference) ?? [];

    if (providerRows.length > 1) {
      exceptions.push(Object.freeze({ reference, reason: "DUPLICATE_PROVIDER_SETTLEMENT", count: providerRows.length }));
      continue;
    }
    if (ledgerRows.length > 1) {
      exceptions.push(Object.freeze({ reference, reason: "DUPLICATE_LEDGER_CREDIT", count: ledgerRows.length }));
      continue;
    }
    if (providerRows.length === 0) {
      exceptions.push(Object.freeze({ reference, reason: "LEDGER_CREDIT_WITHOUT_PROVIDER_SETTLEMENT" }));
      continue;
    }
    if (ledgerRows.length === 0) {
      exceptions.push(Object.freeze({ reference, reason: "PROVIDER_SETTLEMENT_WITHOUT_LEDGER_CREDIT" }));
      continue;
    }
    if (providerRows[0].amountMinor !== ledgerRows[0].amountMinor) {
      exceptions.push(Object.freeze({
        reference,
        reason: "SETTLEMENT_LEDGER_AMOUNT_MISMATCH",
        providerAmountMinor: providerRows[0].amountMinor,
        ledgerAmountMinor: ledgerRows[0].amountMinor
      }));
      continue;
    }
    matched.push(Object.freeze({ reference, amountMinor: providerRows[0].amountMinor }));
  }

  return Object.freeze({
    ok: true,
    matched: Object.freeze(matched),
    exceptions: Object.freeze(exceptions),
    matchedCount: matched.length,
    exceptionCount: exceptions.length
  });
}
