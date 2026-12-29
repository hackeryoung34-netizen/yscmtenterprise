let verifierPromise;

async function getVerifier() {
  if (!verifierPromise) {
    verifierPromise = import("../../caller-api/src/auth/neon-token.mjs")
      .then(({ createNeonTokenVerifierFromEnv }) => createNeonTokenVerifierFromEnv());
  }
  return verifierPromise;
}

async function requireCallerIdentity(req) {
  const header = req.headers && req.headers.authorization;
  if (typeof header !== "string" || !/^Bearer [^\s]+$/i.test(header)) {
    const error = new Error("Authentication required.");
    error.statusCode = 401;
    throw error;
  }

  try {
    const verifier = await getVerifier();
    return await verifier(header.slice(7));
  } catch {
    const error = new Error("Your session is invalid or expired.");
    error.statusCode = 401;
    throw error;
  }
}

function sendJson(res, status, body) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Pragma", "no-cache");
  return res.send(JSON.stringify(body));
}

module.exports = { requireCallerIdentity, sendJson };
