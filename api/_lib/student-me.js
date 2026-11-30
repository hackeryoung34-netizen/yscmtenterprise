"use strict";

const resolveStudentSession = require("./student-session");

function send(res, status, body) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Vary", "Cookie");
  return res.send(JSON.stringify(body));
}

module.exports = async function studentMe(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed." });
  }

  const identity = await resolveStudentSession(req);
  if (!identity.ok) {
    return send(res, identity.status, { error: identity.error });
  }

  try {
    const profiles = await callPortalFunction("get_my_profile", identity.user.id);
    const profile = profiles[0] || null;
    return send(res, 200, {
      authenticated: true,
      user: identity.user,
      session: { expiresAt: identity.session.expiresAt },
      profileStatus: profile ? "linked" : "not_linked",
      profile
    });
  } catch (error) {
    if (error && error.code === "PORTAL_DATA_NOT_CONFIGURED") {
      return send(res, 200, {
        authenticated: true,
        user: identity.user,
        session: { expiresAt: identity.session.expiresAt },
        profileStatus: "not_loaded",
        message: "Your sign-in is valid. Student profile data is not connected yet."
      });
    }
    return send(res, 503, { error: "Your student profile is temporarily unavailable." });
  }
};
