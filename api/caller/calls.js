const { requireCallerIdentity, sendJson } = require("../_lib/caller-auth");

module.exports = async function callerCalls(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  try {
    await requireCallerIdentity(req);
    // Fail closed until Twilio credentials, country Geo Permissions, pricing,
    // KYC, atomic wallet reservation, and signed callback reconciliation pass review.
    return sendJson(res, 503, {
      error: "Live calling is not enabled yet.",
      callingEnabled: false
    });
  } catch (error) {
    const status = error.statusCode || 503;
    return sendJson(res, status, { error: status === 401 ? error.message : "CALLER calling service is temporarily unavailable." });
  }
};
