const { getCallerPool } = require("../_lib/caller-db");
const { requireCallerIdentity, sendJson } = require("../_lib/caller-auth");
const { makeIdentityAssertion, makeAccountAssertion } = require("../_lib/caller-context");

async function getOrCreateAccount(client, identity) {
  const issuer = new URL(process.env.NEON_AUTH_BASE_URL).origin;
  const subject = identity.userId;

  // Identity context comes only from the verified Neon Auth token.
  const identityAssertion = makeIdentityAssertion({ issuer, subject });
  await client.query("SELECT set_config('app.caller_issuer', $1, true)", [issuer]);
  await client.query("SELECT set_config('app.caller_subject', $1, true)", [subject]);
  await client.query("SELECT set_config('app.caller_identity_payload', $1, true)", [identityAssertion.payload]);
  await client.query("SELECT set_config('app.caller_identity_signature', $1, true)", [identityAssertion.signature]);
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    issuer + ":" + subject
  ]);

  const existingIdentity = await client.query(
    `SELECT account_id
       FROM caller_auth_identities
      WHERE issuer = $1 AND subject = $2
      LIMIT 1`,
    [issuer, subject]
  );

  if (existingIdentity.rows[0]) {
    const accountId = existingIdentity.rows[0].account_id;
    const accountAssertion = makeAccountAssertion({ accountId, issuer, subject });
    await client.query("SELECT set_config('app.caller_account_payload', $1, true)", [accountAssertion.payload]);
    await client.query("SELECT set_config('app.caller_account_signature', $1, true)", [accountAssertion.signature]);
    const existing = await client.query(
      `SELECT id, status, kyc_status, role, display_name, created_at
         FROM caller_accounts
        WHERE id = $1
        LIMIT 1`,
      [accountId]
    );
    if (!existing.rows[0]) throw new Error("CALLER identity account is unavailable.");
    return existing.rows[0];
  }

  const account = await client.query(
    `INSERT INTO caller_accounts (status, kyc_status, role)
     VALUES ('pending', 'not_started', 'user')
     RETURNING id, status, kyc_status, role, display_name, created_at`
  );
  const accountId = account.rows[0].id;
  const accountAssertion = makeAccountAssertion({ accountId, issuer, subject });
  await client.query("SELECT set_config('app.caller_account_payload', $1, true)", [accountAssertion.payload]);
  await client.query("SELECT set_config('app.caller_account_signature', $1, true)", [accountAssertion.signature]);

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
    [accountId, issuer, subject]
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
