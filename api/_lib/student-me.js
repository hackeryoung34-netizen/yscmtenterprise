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

  // This endpoint deliberately exposes only the verified Better Auth identity.
  // Legacy student profile/link data is withheld until the scoped DB API is deployed.
  return send(res, 200, {
    authenticated: true,
    user: identity.user,
    session: { expiresAt: identity.session.expiresAt },
    profileStatus: "not_linked_or_not_loaded",
    message: "Your sign-in is valid. Student profile data will appear after secure account linking is enabled."
  });
};
