const { getCallerPool } = require("../_lib/caller-db");
const { requireCallerIdentity, sendJson } = require("../_lib/caller-auth");

function destinationCountry(destination) {
  if (destination.startsWith("+234")) return "NG";
  if (destination.startsWith("+212")) return "MA";
  return null;
}

module.exports = async function callerQuote(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  try {
    await requireCallerIdentity(req);
    const destination = req.body && req.body.destination;
    if (typeof destination !== "string" || !/^\+[1-9][0-9]{7,14}$/.test(destination)) {
      return sendJson(res, 400, { error: "Enter a valid international phone number." });
    }

    const country = destinationCountry(destination);
    if (!country) {
      return sendJson(res, 422, { error: "This destination is not supported." });
    }

    const pool = getCallerPool();
    const route = await pool.query(
      "SELECT country_code, enabled, rate_per_minute_minor, minimum_charge_minor, billing_increment_seconds, currency FROM caller_route_config WHERE country_code = $1",
      [country]
    );
    const config = route.rows[0];
    if (!config || config.enabled !== true || !config.rate_per_minute_minor) {
      return sendJson(res, 503, { error: "Calling to this destination is not available yet." });
    }

    return sendJson(res, 200, {
      country: config.country_code,
      currency: config.currency,
      ratePerMinuteMinor: Number(config.rate_per_minute_minor),
      minimumChargeMinor: Number(config.minimum_charge_minor || 0),
      billingIncrementSeconds: config.billing_increment_seconds,
      quoteOnly: true
    });
  } catch (error) {
    const status = error.statusCode || 503;
    return sendJson(res, status, { error: status === 401 ? error.message : "CALLER quote service is temporarily unavailable." });
  }
};
