import { assertMinorUnits, addMinorUnits } from "../money.mjs";

const DIRECTIONS = new Set(["debit", "credit"]);
const ACCOUNT_ID = /^[A-Za-z0-9][A-Za-z0-9:_-]{2,127}$/;

/**
 * Validates a proposed immutable NGN ledger journal.
 * This is pure validation only: it does not persist, reserve or transfer funds.
 */
export function validateJournal({ idempotencyKey, currency, entries }) {
  if (typeof idempotencyKey !== "string" || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
    return Object.freeze({ valid: false, reason: "INVALID_IDEMPOTENCY_KEY" });
  }

  if (currency !== "NGN") {
    return Object.freeze({ valid: false, reason: "UNSUPPORTED_CURRENCY" });
  }

  if (!Array.isArray(entries) || entries.length < 2 || entries.length > 100) {
    return Object.freeze({ valid: false, reason: "INVALID_ENTRY_COUNT" });
  }

  let debits = 0;
  let credits = 0;

  try {
    for (const entry of entries) {
      if (!entry || typeof entry.accountId !== "string" || !ACCOUNT_ID.test(entry.accountId)) {
        return Object.freeze({ valid: false, reason: "INVALID_ACCOUNT_ID" });
      }
      if (!DIRECTIONS.has(entry.direction)) {
        return Object.freeze({ valid: false, reason: "INVALID_DIRECTION" });
      }
      assertMinorUnits(entry.amountMinor, "entry.amountMinor");
      if (entry.amountMinor === 0) {
        return Object.freeze({ valid: false, reason: "ZERO_VALUE_ENTRY" });
      }

      if (entry.direction === "debit") {
        debits = addMinorUnits(debits, entry.amountMinor);
      } else {
        credits = addMinorUnits(credits, entry.amountMinor);
      }
    }
  } catch {
    return Object.freeze({ valid: false, reason: "INVALID_OR_OVERFLOWING_AMOUNT" });
  }

  if (debits !== credits) {
    return Object.freeze({ valid: false, reason: "UNBALANCED_JOURNAL" });
  }

  return Object.freeze({
    valid: true,
    currency: "NGN",
    totalMinor: debits,
    entryCount: entries.length
  });
}

/**
 * Constructs a balanced journal for a settled top-up.
 * Account identifiers are supplied by trusted server configuration only.
 */
export function buildSettledTopUpJournal({ idempotencyKey, userWalletAccountId, paymentClearingAccountId, amountMinor }) {
  const result = validateJournal({
    idempotencyKey,
    currency: "NGN",
    entries: [
      { accountId: paymentClearingAccountId, direction: "debit", amountMinor },
      { accountId: userWalletAccountId, direction: "credit", amountMinor }
    ]
  });

  if (!result.valid) return result;
  return Object.freeze({
    ...result,
    entries: Object.freeze([
      Object.freeze({ accountId: paymentClearingAccountId, direction: "debit", amountMinor }),
      Object.freeze({ accountId: userWalletAccountId, direction: "credit", amountMinor })
    ])
  });
}
