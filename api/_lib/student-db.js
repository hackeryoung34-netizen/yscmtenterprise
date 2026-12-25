const { neon } = require("@neondatabase/serverless");

let sql;

function getStudentSql() {
  const connectionString = process.env.STUDENT_DATABASE_URL || "";
  if (!connectionString) {
    const error = new Error("Student database is not configured.");
    error.code = "STUDENT_DATABASE_NOT_CONFIGURED";
    throw error;
  }
  if (!sql) sql = neon(connectionString);
  return sql;
}

module.exports = { getStudentSql };
