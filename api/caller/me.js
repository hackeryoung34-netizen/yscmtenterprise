const { getCallerPool } = require("../_lib/caller-db");
const { requireCallerIdentity, sendJson } = require("../_lib/caller-auth");

async function getOrCreateAccount(client, identity) {
  const issuer = new URL(process.env.NEON_AUTH_BASE_URL).origin;
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    issuer + ":" + identity.userId
  ]);

  const existing = await client.query(
    `SELECT a.id, a.status, a.kyc_status, a.role, a.display_name, a.created_at
       FROM caller_auth_identities i
       JOIN caller_accounts a ON a.id = i.account_id
      WHERE i.issuer = $1 AND i.subject = $2
      LIMIT 1`,
    [issuer, identity.userId]
  );
  if (existing.rows[0]) return existing.rows[0];

  const account = await client.query(
    `INSERT INTO caller_accounts (status, kyc_status, role)
     VALUES ('pending', 'not_started', 'user')
     RETURNING id, status, kyc_status, role, display_name, created_at`
  );
  const accountId = account.rows[0].id;
  const walletLedger = await client.query(
    `INSERT INTO caller_ledger_accounts (account_code, account_name, account_class, currency)
     VALUES ($1, 'Customer wallet liability', 'liability', 'NGN')
     RETURNING id`,
    ["WALLET:" + accountId]
  );
  await client.query(
    `INSERT INTO caller_wallet_accounts (owner_account_id, currency, liability_ledger_account_id)
     VALUES ($1, 'NGN', $2)`,
    [accountId, walletLedger.rows[0].id]
  );
  await client.query(
    `INSERT INTO caller_auth_identities (account_id, issuer, subject)
     VALUES ($1, $2, $3)`,
    [accountId, issuer, identity.userId]
  );

  return account.rows[0];
}

module.exports = async function callerMe(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  let client;
  try {
    const identity = await requireCallerIdentity(req);
    const pool = getCallerPool();
    client = await pool.connect();
    await client.query("BEGIN");
    const account = await getOrCreateAccount(client, identity);
    await client.query("COMMIT");

    return sendJson(res, 200, {
      id: account.id,
      status: account.status,
      kycStatus: account.kyc_status,
      role: account.role,
      displayName: account.display_name,
      createdAt: account.created_at
    });
  } catch (error) {
    if (client) {
      try { await client.query("ROLLBACK"); } catch {}
    }
    const status = error.statusCode || (error.code === "CALLER_DATABASE_NOT_CONFIGURED" ? 503 : 503);
    return sendJson(res, status, { error: status === 401 ? error.message : "CALLER account service is temporarily unavailable." });
  } finally {
    if (client) client.release();
  }
};
