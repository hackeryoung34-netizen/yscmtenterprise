const { Pool } = require("pg");

let pool;

function getCallerPool() {
  const connectionString = process.env.CALLER_DATABASE_URL;
  if (!connectionString) {
    const error = new Error("CALLER database is not configured.");
    error.code = "CALLER_DATABASE_NOT_CONFIGURED";
    throw error;
  }

  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 2,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
      application_name: "yscmt-caller-api"
    });
    pool.on("error", () => {
      // Do not log connection strings, credentials, or provider details.
    });
  }

  return pool;
}

module.exports = { getCallerPool };
