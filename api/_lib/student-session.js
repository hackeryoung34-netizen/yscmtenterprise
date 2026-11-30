"use strict";

const { getStudentSession } = require("./student-auth");

/**
 * Resolve the current student identity from a Better Auth session cookie.
 * Never accept a user ID from query/body/route params as authentication.
 */
module.exports = async function resolveStudentSession(req) {
  try {
    const session = await getStudentSession(req);
    const user = session && session.user;
    const sessionData = session && session.session;

    if (!user || typeof user.id !== "string" || !user.id ||
        !sessionData || typeof sessionData.id !== "string" || !sessionData.id) {
      return { ok: false, status: 401, error: "Sign in is required." };
    }

    return {
      ok: true,
      user: {
        id: user.id,
        email: typeof user.email === "string" ? user.email : null,
        name: typeof user.name === "string" ? user.name : null,
        emailVerified: user.emailVerified === true
      },
      session: {
        id: sessionData.id,
        expiresAt: sessionData.expiresAt || null
      }
    };
  } catch {
    return { ok: false, status: 503, error: "Student Portal authentication is temporarily unavailable." };
  }
};
