const { getCallerPool } = require("../_lib/caller-db");
const { requireCallerIdentity, sendJson } = require("../_lib/caller-auth");
const { makeIdentityAssertion, makeAccountAssertion } = require("../_lib/caller-context");

module.exports = async function callerWallet(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  let client;
  try {
    const identity = await requireCallerIdentity(req);
    const issuer = new URL(process.env.NEON_AUTH_BASE_URL).origin;
    const pool = getCallerPool();
    client = await pool.connect();
    await client.query("BEGIN");

    // Resolve account from the verified issuer+subject pair before setting row scope.
    const identityAssertion = makeIdentityAssertion({ issuer, subject: identity.userId });
    await client.query("SELECT set_config('app.caller_issuer', $1, true)", [issuer]);
    await client.query("SELECT set_config('app.caller_subject', $1, true)", [identity.userId]);
    await client.query("SELECT set_config('app.caller_identity_payload', $1, true)", [identityAssertion.payload]);
    await client.query("SELECT set_config('app.caller_identity_signature', $1, true)", [identityAssertion.signature]);
    const identityResult = await client.query(
      `SELECT account_id
         FROM caller_auth_identities
        WHERE issuer = $1 AND subject = $2
        LIMIT 1`,
      [issuer, identity.userId]
    );

    if (!identityResult.rows[0]) {
      await client.query("ROLLBACK");
      return sendJson(res, 404, { error: "CALLER wallet is not initialized." });
    }

    const accountAssertion = makeAccountAssertion({
      accountId: identityResult.rows[0].account_id,
      issuer,
      subject: identity.userId
    });
    await client.query("SELECT set_config('app.caller_account_payload', $1, true)", [accountAssertion.payload]);
    await client.query("SELECT set_config('app.caller_account_signature', $1, true)", [accountAssertion.signature]);

    const result = await client.query(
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
         FROM caller_wallet_accounts w
        WHERE w.owner_account_id = $1 AND w.status = 'active'
        LIMIT 1`,
      [identityResult.rows[0].account_id]
    );

    await client.query("COMMIT");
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
    if (client) {
      try { await client.query("ROLLBACK"); } catch {}
    }
    const status = error.statusCode || (error.code === "CALLER_DATABASE_NOT_CONFIGURED" ? 503 : 503);
    return sendJson(res, status, { error: status === 401 ? error.message : "CALLER wallet service is temporarily unavailable." });
  } finally {
    if (client) client.release();
  }
};
