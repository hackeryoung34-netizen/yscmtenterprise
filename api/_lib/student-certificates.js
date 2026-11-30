"use strict";

const resolveStudentSession = require("./student-session");
const { callPortalFunction } = require("./student-data");

function send(res, status, body) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Vary", "Cookie");
  return res.send(JSON.stringify(body));
}

module.exports = async function studentCertificates(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed." });
  }
  const identity = await resolveStudentSession(req);
  if (!identity.ok) return send(res, identity.status, { error: identity.error });
  try {
    const certificates = await callPortalFunction("list_my_certificates", identity.user.id);
    return send(res, 200, { certificates });
  } catch (error) {
    if (error && error.code === "PORTAL_DATA_NOT_CONFIGURED") {
      return send(res, 503, { error: "Student records are not connected yet." });
    }
    return send(res, 503, { error: "Your certificates are temporarily unavailable." });
  }
};
