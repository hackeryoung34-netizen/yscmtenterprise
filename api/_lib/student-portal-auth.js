const { Pool } = require("pg");
const { betterAuth } = require("better-auth");
const { createAuthMiddleware, APIError } = require("better-auth/api");

let pool;
let instance;

function getAuthPool() {
  const connectionString = process.env.YSCMT_STUDENT_PORTAL_DATABASE_URL;
  if (!connectionString) throw new Error("YSCMT Student Portal auth database is not configured.");
  if (!pool) {
    pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
    pool.on("error", (error) => console.error("[YSCMT Student Portal auth database]", error.message));
  }
  return pool;
}

function getSuperAdminEmail() {
  return (process.env.YSCMT_PORTAL_SUPER_ADMIN_EMAIL || "yscmtenterprise@gmail.com").trim().toLowerCase();
}

function getAuth() {
  if (!instance) {
    const baseURL = process.env.BETTER_AUTH_URL;
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!baseURL || !secret) throw new Error("YSCMT Student Portal authentication is not configured.");
    instance = betterAuth({
      database: getAuthPool(),
      secret,
      baseURL,
      basePath: "/api/student-portal/auth",
      trustedOrigins: [baseURL],
      emailAndPassword: { enabled: true, disableSignUp: false },
      hooks: {
        before: createAuthMiddleware(async (ctx) => {
          if (ctx.path === "/sign-up/email") {
            const email = String(ctx.body?.email || "").trim().toLowerCase();
            if (!email || email !== getSuperAdminEmail()) {
              throw new APIError("FORBIDDEN", { message: "Student Portal account registration is currently restricted." });
            }
          }
        })
      },
      session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
      advanced: {
        defaultCookieAttributes: { httpOnly: true, secure: true, sameSite: "lax", path: "/" }
      }
    });
  }
  return instance;
}

module.exports = { getAuth, getAuthPool, getSuperAdminEmail };
