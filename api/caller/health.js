const { sendJson } = require("../_lib/caller-auth");

module.exports = async function callerHealth(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  return sendJson(res, 200, {
    service: "YSCMT CALLER",
    status: "initializing",
    authentication: "not_connected",
    paymentsEnabled: false,
    callingEnabled: false,
    supportedDestinations: ["NG", "MA"]
  });
};
