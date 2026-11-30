const { Pool } = require("pg");

let handlerPromise;

function getAuthContext() {
  if (!handlerPromise) {
    handlerPromise = (async () => {
      const connectionString = process.env.YSCMT_STUDENT_PORTAL_DATABASE_URL;
      const secret = process.env.BETTER_AUTH_SECRET || "";
      const baseURL = (process.env.BETTER_AUTH_URL || "").replace(/\/$/, "");
      if (!connectionString) throw new Error("YSCMT_STUDENT_PORTAL_DATABASE_URL is not configured.");
      if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");
      if (!baseURL.startsWith("https://")) throw new Error("BETTER_AUTH_URL must be the canonical HTTPS portal origin.");

      const [{ betterAuth }, { toNodeHandler }] = await Promise.all([
        import("better-auth"),
        import("better-auth/node")
      ]);

      const pool = new Pool({
        connectionString,
        max: 5,
        idleTimeoutMillis: 10000,
        connectionTimeoutMillis: 5000
      });

      const auth = betterAuth({
        appName: "YSCMT Student Portal",
        database: pool,
        secret,
        baseURL,
        basePath: "/api/student-portal/auth",
        trustedOrigins: [baseURL],
        emailAndPassword: {
          enabled: true,
          disableSignUp: true,
          minPasswordLength: 12,
          maxPasswordLength: 128
        },
        session: {
          expiresIn: 60 * 60 * 24 * 7,
          updateAge: 60 * 60 * 24
        },
        advanced: {
          useSecureCookies: true
        }
      });

      return { auth, handler: toNodeHandler(auth) };
    })().catch((error) => {
      handlerPromise = null;
      throw error;
    });
  }
  return handlerPromise;
}

module.exports = async function studentAuthHandler(req, res) {
  const rawPath = req.query && req.query.authPath;
  const authPath = typeof rawPath === "string" && rawPath ? rawPath : "/ok";
  if (!authPath.startsWith("/") || authPath.startsWith("//") || authPath.includes("..") ||
      !/^\/[A-Za-z0-9_./-]*$/.test(authPath)) {
    res.status(400).setHeader("Cache-Control", "no-store");
    return res.json({ error: "Invalid authentication route." });
  }

  try {
    const query = new URLSearchParams(String(req.url || "").split("?")[1] || "");
    query.delete("route");
    query.delete("authPath");
    req.url = "/api/student-portal/auth" + authPath + (query.toString() ? "?" + query.toString() : "");
    const context = await getAuthContext();
    return context.handler(req, res);
  } catch (error) {
    console.error("[YSCMT Student Portal auth]", {
      name: error && error.name ? error.name : "Error",
      message: error && error.message ? error.message : "Authentication initialization failed"
    });
    if (!res.headersSent) {
      res.status(503).setHeader("Cache-Control", "no-store");
      return res.json({ error: "Student Portal authentication is temporarily unavailable." });
    }
  }
};

module.exports.getStudentSession = async function getStudentSession(req) {
  const context = await getAuthContext();
  return context.auth.api.getSession({ headers: req.headers });
};
