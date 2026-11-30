const { Pool } = require("pg");
const { fromNodeHeaders } = require("better-auth/node");
const { getAuth } = require("./student-portal-auth");

let dataPool;

function getDataPool() {
  const connectionString = process.env.YSCMT_STUDENT_PORTAL_DATA_URL;
  if (!connectionString) {
    throw new Error("YSCMT Student Portal data connection is not configured.");
  }
  if (!dataPool) {
    dataPool = new Pool({
      connectionString,
      max: 2,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000
    });
    dataPool.on("error", (error) => {
      console.error("[YSCMT Student Portal data database]", error.message);
    });
  }
  return dataPool;
}

function send(res, status, payload) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.end(JSON.stringify(payload));
}

async function getUser(req) {
  const auth = getAuth();
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers)
  });
  return session && session.user ? session.user : null;
}

async function handle(route, req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed." });
  }

  const user = await getUser(req);
  if (!user) return send(res, 401, { error: "Please sign in to view your student records." });

  const db = getDataPool();
  if (route === "student-me") {
    const result = await db.query(
      "select full_name, phone from portal_api.get_my_profile($1)",
      [user.id]
    );
    const profile = result.rows[0] || null;
    return send(res, 200, {
      authenticated: true,
      user: { id: user.id, email: user.email, name: user.name || null },
      profile
    });
  }
  if (route === "student-my-courses") {
    const result = await db.query(
      "select * from portal_api.list_my_enrolments($1)",
      [user.id]
    );
    return send(res, 200, { enrolments: result.rows });
  }
  if (route === "student-progress") {
    const result = await db.query(
      "select * from portal_api.list_my_progress($1)",
      [user.id]
    );
    return send(res, 200, { progress: result.rows });
  }
  if (route === "student-certificates") {
    const result = await db.query(
      "select * from portal_api.list_my_certificates($1)",
      [user.id]
    );
    return send(res, 200, { certificates: result.rows });
  }
  return send(res, 404, { error: "Student portal route not found." });
}

module.exports = { handle };
