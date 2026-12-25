import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import pg from "pg";
import nodemailer from "nodemailer";

const { Pool } = pg;
const databaseUrl = process.env.YSCMT_STUDENT_PORTAL_DATABASE_URL || "";
const authSecret = process.env.BETTER_AUTH_SECRET || "";
const baseURL = process.env.BETTER_AUTH_URL || "";
const smtpUser = process.env.YSCMT_GMAIL_SMTP_USER || "";
const smtpPassword = process.env.YSCMT_GMAIL_SMTP_APP_PASSWORD || "";

if (!databaseUrl || !authSecret || authSecret.length < 32 || !baseURL || !smtpUser || !smtpPassword) {
  throw new Error("Student Portal authentication is not fully configured.");
}

const pool = new Pool({
  connectionString: databaseUrl,
  max: 3,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 7000,
  options: "-c search_path=student_auth,public"
});

const mailer = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: { user: smtpUser, pass: smtpPassword }
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

async function sendPortalMail({ to, subject, url, intro }) {
  const safeUrl = escapeHtml(url);
  await mailer.sendMail({
    from: `YSCMT Enterprise Student Portal <${smtpUser}>`,
    to,
    subject,
    text: `${intro}\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033"><h2>YSCMT Enterprise</h2><p>${escapeHtml(intro)}</p><p><a href="${safeUrl}">Continue securely</a></p><p>If you did not request this, you can ignore this email.</p></div>`
  });
}

export const auth = betterAuth({
  appName: "YSCMT Student Portal",
  baseURL,
  basePath: "/api/auth",
  secret: authSecret,
  database: pool,
  trustedOrigins: [
    "https://www.yscmtenterprise.ng",
    "https://yscmtenterprise.ng"
  ],
  advanced: {
    database: { generateId: "uuid" },
    useSecureCookies: true,
    cookiePrefix: "yscmt_student"
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    minPasswordLength: 12,
    maxPasswordLength: 100,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendPortalMail({
        to: user.email,
        subject: "Reset your YSCMT Student Portal password",
        url,
        intro: "A password reset was requested for your YSCMT Student Portal account."
      });
    }
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendPortalMail({
        to: user.email,
        subject: "Verify your YSCMT Student Portal email",
        url,
        intro: "Confirm your email address to activate your YSCMT Student Portal sign-in."
      });
    },
    afterEmailVerification: async (user) => {
      const email = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
      if (!email || !user.id || user.emailVerified !== true) return;
      const match = await pool.query(
        `select id::text as id
           from public.students
          where lower(email)=lower($1)
            and status='active'
            and (auth_user_id is null or auth_user_id=$2::uuid)
          limit 2`,
        [email, user.id]
      );
      if (match.rows.length !== 1) {
        console.error("[YSCMT Student Auth] Verified account has no unique active student record to link.");
        return;
      }
      const linked = await pool.query(
        `update public.students
            set auth_user_id=$1::uuid,updated_at=now()
          where id=$2::uuid
            and status='active'
            and (auth_user_id is null or auth_user_id=$1::uuid)
          returning id`,
        [user.id, match.rows[0].id]
      );
      if (linked.rowCount !== 1) {
        console.error("[YSCMT Student Auth] Verified student account link requires reconciliation.");
      }
    }
  },
  user: {
    changeEmail: { enabled: false },
    deleteUser: { enabled: false }
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const email = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
          if (!email) {
            throw new APIError("FORBIDDEN", { message: "Registration is available only to students with an active YSCMT record." });
          }
          const match = await pool.query(
            `select id::text as id,full_name
               from public.students
              where lower(email)=lower($1)
                and status='active'
                and auth_user_id is null
              limit 2`,
            [email]
          );
          if (match.rows.length !== 1) {
            throw new APIError("FORBIDDEN", { message: "Registration is available only to students with an active YSCMT record. Please contact the Academy." });
          }
          return { data: { ...user, name: match.rows[0].full_name } };
        },
      }
    }
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email" || ctx.path === "/reset-password" || ctx.path === "/change-password") {
        const password = ctx.body && (ctx.body.password || ctx.body.newPassword);
        if (typeof password !== "string" || password.length < 12 || password.length > 100 ||
            !/[A-Z]/.test(password) || !/[a-z]/.test(password) ||
            !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
          throw new APIError("BAD_REQUEST", {
            message: "Use 12–100 characters with uppercase, lowercase, a number and a special character."
          });
        }
      }
    })
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 10
  }
});
