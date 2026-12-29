const { getCallerPool } = require("../_lib/caller-db");
const { requireCallerIdentity, sendJson } = require("../_lib/caller-auth");

module.exports = async function callerWallet(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  try {
    const identity = await requireCallerIdentity(req);
    const issuer = new URL(process.env.NEON_AUTH_BASE_URL).origin;
    const pool = getCallerPool();
    const result = await pool.query(
      `SELECT w.id AS wallet_id,
              w.currency,
              COALESCE((
                SELECT SUM(CASE WHEN e.direction = 'credit' THEN e.amount_minor ELSE -e.amount_minor END)
                  FROM caller_ledger_entries e
                  JOIN caller_ledger_journals j ON j.id = e.journal_id
                 WHERE e.wallet_id = w.id AND j.status = 'posted'
              ), 0)::bigint AS available_minor,
              COALESCE((
                SELECT SUM(c.reserved_amount_minor)
                  FROM caller_calls c
                 WHERE c.wallet_id = w.id
                   AND c.status IN ('requested','queued','ringing','in_progress')
              ), 0)::bigint AS active_reserved_minor
         FROM caller_auth_identities i
         JOIN caller_wallet_accounts w ON w.owner_account_id = i.account_id
        WHERE i.issuer = $1 AND i.subject = $2 AND w.status = 'active'
        LIMIT 1`,
      [issuer, identity.userId]
    );

    if (!result.rows[0]) {
      return sendJson(res, 404, { error: "CALLER wallet is not initialized." });
    }

    const row = result.rows[0];
    return sendJson(res, 200, {
      currency: row.currency,
      availableMinor: Number(row.available_minor),
      reservedMinor: Number(row.active_reserved_minor)
    });
  } catch (error) {
    const status = error.statusCode || (error.code === "CALLER_DATABASE_NOT_CONFIGURED" ? 503 : 503);
    return sendJson(res, status, { error: status === 401 ? error.message : "CALLER wallet service is temporarily unavailable." });
  }
};
