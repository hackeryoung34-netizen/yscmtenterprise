const { Pool } = require("pg");
const { betterAuth } = require("better-auth");

let pool;
let instance;

function getAuthPool() {
  const connectionString = process.env.YSCMT_STUDENT_PORTAL_DATABASE_URL;
  if (!connectionString) {
    throw new Error("YSCMT Student Portal auth database is not configured.");
  }
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000
    });
    pool.on("error", (error) => {
      console.error("[YSCMT Student Portal auth database]", error.message);
    });
  }
  return pool;
}

function getAuth() {
  if (!instance) {
    const baseURL = process.env.BETTER_AUTH_URL;
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!baseURL || !secret) {
      throw new Error("YSCMT Student Portal authentication is not configured.");
    }
    instance = betterAuth({
      database: getAuthPool(),
      secret,
      baseURL,
      basePath: "/api/student-portal/auth",
      trustedOrigins: [baseURL],
      emailAndPassword: {
        enabled: true,
        disableSignUp: true
      },
      session: {
        expiresIn: 60 * 60 * 24 * 14,
        updateAge: 60 * 60 * 24
      },
      advanced: {
        defaultCookieAttributes: {
          httpOnly: true,
          secure: true,
          sameSite: "lax",
          path: "/"
        }
      }
    });
  }
  return instance;
}

module.exports = { getAuth, getAuthPool };
