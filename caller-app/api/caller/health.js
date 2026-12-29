const { sendJson } = require("../_lib/caller-auth");
const { getCallerPool } = require("../_lib/caller-db");

async function checkDatabase() {
  try {
    const pool = getCallerPool();
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

async function checkAuthentication() {
  try {
    const rawUrl = process.env.NEON_AUTH_JWKS_URL;
    if (!rawUrl) return false;
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.hash) return false;
    const response = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { accept: "application/json" } });
    if (!response.ok) return false;
    const jwks = await response.json();
    return Array.isArray(jwks.keys) && jwks.keys.length > 0;
  } catch {
    return false;
  }
}

module.exports = async function callerHealth(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  const [databaseReady, authenticationReady] = await Promise.all([
    checkDatabase(),
    checkAuthentication()
  ]);
  const ready = databaseReady && authenticationReady;

  return sendJson(res, ready ? 200 : 503, {
    service: "YSCMT CALLER",
    status: ready ? "ready" : "degraded",
    authentication: authenticationReady ? "connected" : "unavailable",
    database: databaseReady ? "connected" : "unavailable",
    paymentsEnabled: false,
    callingEnabled: false,
    supportedDestinations: ["NG", "MA"]
  });
};
