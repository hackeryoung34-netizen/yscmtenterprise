"use strict";

const { Pool } = require("pg");

let pool;

function getPool() {
  const connectionString = process.env.YSCMT_STUDENT_PORTAL_DATA_URL;
  if (!connectionString) {
    const error = new Error("Student Portal scoped data connection is not configured.");
    error.code = "PORTAL_DATA_NOT_CONFIGURED";
    throw error;
  }
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
      statement_timeout: 5000,
      query_timeout: 6000
    });
  }
  return pool;
}

/**
 * Call only reviewed portal_api functions. Do not add direct table queries here.
 * The auth user ID must come from the server-validated Better Auth session.
 */
async function callPortalFunction(functionName, authUserId, args = []) {
  const allowed = new Set([
    "list_my_enrolments",
    "list_my_progress",
    "list_my_certificates",
    "get_my_profile"
  ]);
  if (!allowed.has(functionName)) throw new Error("Unapproved Student Portal data function.");
  if (typeof authUserId !== "string" || !authUserId) throw new Error("Authenticated user ID is required.");

  const placeholders = [authUserId, ...args].map((_, index) => "$" + (index + 1)).join(", ");
  const values = [authUserId, ...args];
  const result = await getPool().query(
    "select * from portal_api." + functionName + "(" + placeholders + ")",
    values
  );
  return result.rows;
}

module.exports = { callPortalFunction };
