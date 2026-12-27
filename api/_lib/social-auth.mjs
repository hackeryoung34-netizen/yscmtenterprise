import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import pg from "pg";
import nodemailer from "nodemailer";

const { Pool } = pg;
const databaseUrl = process.env.STUDENT_DATABASE_URL || process.env.YSCMT_STUDENT_PORTAL_DATABASE_URL || "";
const authSecret = process.env.BETTER_AUTH_SECRET || "";
const baseURL = process.env.BETTER_AUTH_URL || "";
const smtpUser = process.env.YSCMT_GMAIL_SMTP_USER || "";
const smtpPassword = process.env.YSCMT_GMAIL_SMTP_APP_PASSWORD || "";

if (!databaseUrl || !authSecret || authSecret.length < 32 || !baseURL || !smtpUser || !smtpPassword) {
  throw new Error("YSCMT Social authentication is not fully configured.");
}
const pool = new Pool({
  connectionString: databaseUrl,
  max: 3,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 7000,
  options: "-c search_path=social_auth,public"
});
const mailer = nodemailer.createTransport({
  host: "smtp.gmail.com", port: 465, secure: true,
  auth: { user: smtpUser, pass: smtpPassword }
});
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
async function sendMail({to,subject,url,intro}) {
  const safeUrl=escapeHtml(url);
  await mailer.sendMail({
    from: `YSCMT Social <${smtpUser}>`, to, subject,
    text: `${intro}\n\n${url}\n\nIf you did not request this, ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033"><h2>YSCMT Social</h2><p>${escapeHtml(intro)}</p><p><a href="${safeUrl}">Continue securely</a></p><p>If you did not request this, ignore this email.</p></div>`
  });
}
export const auth = betterAuth({
  appName: "YSCMT Social",
  baseURL,
  basePath: "/api/social/auth",
  secret: authSecret,
  database: pool,
  trustedOrigins: ["https://www.yscmtenterprise.ng","https://yscmtenterprise.ng"],
  advanced: { database: { generateId: "uuid" }, useSecureCookies: true, cookiePrefix: "yscmt_social" },
  session: { expiresIn: 60*60*24*30, updateAge: 60*60*24 },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      const path = ctx.path;
      const returned = ctx.context && ctx.context.returned;
      const failed = isAPIError(returned) ||
        Number(returned && returned.status) >= 400 ||
        Number(returned && returned.statusCode) >= 400 ||
        Number(returned && returned.body && returned.body.status) >= 400;
      const headers = ctx.headers;
      const rawIp = String(headers && (headers.get("x-real-ip") || headers.get("x-forwarded-for")) || "").split(",")[0].trim();
      let maskedIp = null;
      if (/^\\d{1,3}(?:\\.\\d{1,3}){3}$/.test(rawIp)) maskedIp = rawIp.replace(/\\.\\d{1,3}$/, ".xxx");
      else if (rawIp.includes(":")) maskedIp = rawIp.split(":").slice(0, 4).join(":") + "::";
      const userAgent = String(headers && headers.get("user-agent") || "").slice(0, 500) || null;

      if (path === "/sign-in/email" && failed) {
        try {
          const email = String(ctx.body && ctx.body.email || "").trim().toLowerCase();
          if (!email || email.length > 320) return;
          const found = await pool.query(
            'select id from social_auth."user" where lower(email) = $1 limit 1',
            [email]
          );
          if (!found.rows.length) return;
          await pool.query(
            "insert into public.social_security_events(user_id,event_type,ip_address,user_agent) values($1,'failed_sign_in',$2,$3)",
            [found.rows[0].id, maskedIp, userAgent]
          );
        } catch (error) {
          console.error("[YSCMT Social failed sign-in audit]", error && error.message ? error.message : "Audit event could not be saved");
        }
        return;
      }

      if (failed) return;
      const eventTypes = {
        "/change-password": "password_changed",
        "/two-factor/enable": "two_factor_enabled",
        "/two-factor/disable": "two_factor_disabled",
        "/two-factor/generate-backup-codes": "two_factor_recovery_codes_regenerated"
      };
      const eventType = eventTypes[path];
      if (!eventType) return;
      try {
        const context = ctx.context || {};
        const session = context.session || context.newSession;
        const userId = session && session.user && session.user.id;
        if (!userId) return;
        await pool.query(
          "insert into public.social_security_events(user_id,event_type,ip_address,user_agent) values($1,$2,$3,$4)",
          [userId, eventType, maskedIp, userAgent]
        );
      } catch (error) {
        console.error("[YSCMT Social security-change audit]", error && error.message ? error.message : "Audit event could not be saved");
      }
    })

  },
  databaseHooks: {
    session: {
      create: {
        after: async (session) => {
          try {
            const rawIp = String(session.ipAddress || "");
            let maskedIp = null;
            if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(rawIp)) maskedIp = rawIp.replace(/\.\d{1,3}$/, ".xxx");
            else if (rawIp.includes(":")) maskedIp = rawIp.split(":").slice(0, 4).join(":") + "::";
            await pool.query(
              `insert into public.social_security_events(user_id,session_id,event_type,ip_address,user_agent)
               values($1,$2,'sign_in',$3,$4) on conflict do nothing`,
              [session.userId, String(session.id), maskedIp, String(session.userAgent || "").slice(0, 500) || null]
            );
          } catch (error) {
            console.error("[YSCMT Social security audit]", error && error.message ? error.message : "Audit event could not be saved");
          }
        }
      }
    }
  },
  emailAndPassword: {
    enabled: true, requireEmailVerification: true, autoSignIn: false,
    minPasswordLength: 12, maxPasswordLength: 100,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({user,url}) => sendMail({
      to:user.email, subject:"Reset your YSCMT Social password", url,
      intro:"A password reset was requested for your YSCMT Social account."
    })
  },
  emailVerification: {
    sendOnSignUp: true, sendOnSignIn: true, autoSignInAfterVerification: false, expiresIn: 60*60,
    sendVerificationEmail: async ({user,url}) => sendMail({
      to:user.email, subject:"Verify your YSCMT Social email", url,
      intro:"Verify your email address to activate your YSCMT Social account."
    })
  },
  user: { changeEmail: {enabled:false}, deleteUser: {enabled:false} },
  plugins: [twoFactor({ issuer: "YSCMT Social" })]
});
