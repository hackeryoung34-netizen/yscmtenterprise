import pg from "pg";
import { betterAuth } from "better-auth";
import { createAuthMiddleware, APIError } from "better-auth/api";
import nodemailer from "nodemailer";

const { Pool } = pg;
let pool;
let instancePromise;
let mailTransport;

function getAuthPool() {
  const connectionString = process.env.YSCMT_STUDENT_PORTAL_DATABASE_URL;
  if (!connectionString) throw new Error("YSCMT Student Portal auth database is not configured.");
  if (!pool) {
    pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
    pool.on("error", (error) => console.error("[YSCMT Student Portal auth database]", error.message));
  }
  return pool;
}

function getMailTransport() {
  const user = process.env.YSCMT_GMAIL_SMTP_USER;
  const pass = process.env.YSCMT_GMAIL_SMTP_APP_PASSWORD;
  if (!user || !pass) throw new Error("Password reset email is not configured. Contact the YSCMT administrator.");
  if (!mailTransport) mailTransport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass: pass.replace(/\\s+/g, "") } });
  return mailTransport;
}

function isStrongPassword(value) {
  return typeof value === "string" && value.length >= 12 && value.length <= 100 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value);
}

function getSuperAdminEmail() {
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
      emailAndPassword: {
        enabled: true, disableSignUp: false, minPasswordLength: 12, maxPasswordLength: 100,
        resetPasswordTokenExpiresIn: 30 * 60,
        revokeSessionsOnPasswordReset: true,
        sendResetPassword: async ({ user, token }) => {
          const adminEmail = getSuperAdminEmail();
          if (String(user.email || "").trim().toLowerCase() !== adminEmail) return;
          const sender = (process.env.YSCMT_GMAIL_SMTP_USER || "").trim().toLowerCase();
          if (sender !== adminEmail) throw new Error("The configured Gmail sender must match the authorised administrator email.");
          if (!token) throw new Error("Better Auth did not provide a password reset token.");
          const resetUrl = new URL("https://www.yscmtenterprise.ng/portal/admin/reset-password.html");
          resetUrl.searchParams.set("token", token);
          const resetLink = resetUrl.toString();
          await getMailTransport().sendMail({
            from: `YSCMT Enterprise <${adminEmail}>`, to: adminEmail,
            subject: "YSCMT Student Portal — Password reset",
            text: `A password reset was requested for your YSCMT administrator account. This link expires in 30 minutes:\n\n${resetLink}\n\nIf you did not request this, ignore this email.`,
            html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#182536"><h2>YSCMT Enterprise</h2><p>A password reset was requested for your Student Portal administrator account.</p><p><a href="${resetLink}" style="display:inline-block;padding:12px 18px;background:#1463a5;color:#fff;text-decoration:none;border-radius:8px">Reset administrator password</a></p><p>This secure link expires in 30 minutes. If you did not request this, ignore this email.</p></div>`
          });
        }
      },
      hooks: {
        before: createAuthMiddleware(async (ctx) => {
          if (ctx.path === "/sign-up/email") {
            if (!isStrongPassword(ctx.body?.password)) {
              throw new APIError("BAD_REQUEST", { message: "Password must be 12–100 characters and include uppercase, lowercase, a number and a special character." });
            }
            const email = String(ctx.body?.email || "").trim().toLowerCase();
            if (!email || email !== getSuperAdminEmail()) {
              throw new APIError("FORBIDDEN", { message: "Student Portal account registration is currently restricted." });
            }
          }
          if (ctx.path === "/reset-password" && !isStrongPassword(ctx.body?.newPassword)) {
            throw new APIError("BAD_REQUEST", { message: "Password must be 12–100 characters and include uppercase, lowercase, a number and a special character." });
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
