import pg from "pg";
import { betterAuth } from "better-auth";
import { createAuthMiddleware, APIError } from "better-auth/api";

const { Pool } = pg;
let pool;
let instancePromise;

export function getAuthPool() {
  const connectionString = process.env.YSCMT_STUDENT_PORTAL_DATABASE_URL;
  if (!connectionString) throw new Error("YSCMT Student Portal auth database is not configured.");
  if (!pool) {
    pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
    pool.on("error", (error) => console.error("[YSCMT Student Portal auth database]", error.message));
  }
  return pool;
}
export function getSuperAdminEmail() {
  return (process.env.YSCMT_PORTAL_SUPER_ADMIN_EMAIL || "yscmtenterprise@gmail.com").trim().toLowerCase();
}
export async function getAuth() {
  if (!instancePromise) {
    instancePromise = Promise.resolve(betterAuth({
      database: getAuthPool(),
      secret: process.env.BETTER_AUTH_SECRET,
      baseURL: process.env.BETTER_AUTH_URL,
      basePath: "/api/student-portal/auth",
      trustedOrigins: [process.env.BETTER_AUTH_URL],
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
    }));
  }
  return instancePromise;
}
