const { Pool } = require("pg");
let authPool;
function getAuthPool() {
  const connectionString = process.env.YSCMT_STUDENT_PORTAL_DATABASE_URL;
  if (!connectionString) throw new Error("YSCMT Student Portal auth database is not configured.");
  if (!authPool) {
    authPool = new Pool({ connectionString, max: 2, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
    authPool.on("error", (error) => console.error("[YSCMT Student Portal auth database]", error.message));
  }
  return authPool;
}
function getSuperAdminEmail() { return (process.env.YSCMT_PORTAL_SUPER_ADMIN_EMAIL || "yscmtenterprise@gmail.com").trim().toLowerCase(); }

let dataPool;
function getDataPool() {
  const connectionString = process.env.YSCMT_STUDENT_PORTAL_DATA_URL;
  if (!connectionString) throw new Error("YSCMT Student Portal data connection is not configured.");
  if (!dataPool) {
    dataPool = new Pool({ connectionString, max: 2, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
    dataPool.on("error", (error) => console.error("[YSCMT Student Portal data database]", error.message));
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
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!baseURL) throw new Error("Better Auth URL is not configured.");
  const response = await fetch(baseURL + "/api/student-portal/auth/get-session", {
    method: "GET",
    headers: { cookie: req.headers.cookie || "", origin: baseURL },
    cache: "no-store"
  });
  if (!response.ok) return null;
  const session = await response.json();
  return session && session.user ? session.user : null;
}
async function requireAdmin(req) {
  const user = await getUser(req);
  if (!user) return { error: "Please sign in to the administrator workspace.", status: 401 };
  const result = await getAuthPool().query(
    "select role, is_active from public.student_portal_roles where auth_user_id = $1 limit 1",
    [user.id]
  );
  const role = result.rows[0];
  if (!role || role.role !== "admin" || role.is_active !== true || String(user.email || "").toLowerCase() !== getSuperAdminEmail()) {
    return { error: "Administrator permission is required.", status: 403 };
  }
  return { user, role: "admin" };
}
async function adminBootstrap(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return send(res, 405, { error: "Method not allowed." }); }
  const email = String(req.body?.email || "").trim().toLowerCase();
  const name = String(req.body?.name || "").trim().slice(0, 120);
  const password = String(req.body?.password || "");
  if (!email || email !== getSuperAdminEmail()) return send(res, 403, { error: "Only the designated Super Admin email can be registered." });
  const strongPassword = password.length >= 12 && password.length <= 100 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password);\n  if (!name || !strongPassword) return send(res, 400, { error: "Enter your name and a 12–100 character password containing uppercase, lowercase, a number and a special character." });
  const db = getAuthPool();
  const existing = await db.query("select id from public.\"user\" where lower(email) = $1 limit 1", [email]);
  let userId = existing.rows[0]?.id;
  if (userId) {
    const user = await getUser(req);
    if (!user || user.id !== userId || String(user.email || "").toLowerCase() !== email) {
      return send(res, 409, { error: "An account already exists for this email. Sign in first to complete administrator activation." });
    }
  } else {
    const admins = await db.query("select count(*)::int as total from public.student_portal_roles where role = 'admin' and is_active = true");
    if (Number(admins.rows[0]?.total || 0) > 0) return send(res, 403, { error: "The initial administrator has already been activated." });
    const baseURL = process.env.BETTER_AUTH_URL;
    const signup = await fetch(baseURL + "/api/student-portal/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: baseURL },
      body: JSON.stringify({ name, email, password })
    });
    const created = await signup.json().catch(() => ({}));
    if (!signup.ok || !created.user?.id) return send(res, signup.status || 400, { error: created.message || created.error?.message || "Account registration could not be completed." });
    userId = created.user.id;
    const cookies = typeof signup.headers.getSetCookie === "function" ? signup.headers.getSetCookie() : [];
    if (cookies.length) res.setHeader("Set-Cookie", cookies);
  }
  await db.query(
    "insert into public.student_portal_roles (auth_user_id, role, is_active) values ($1, 'admin', true) on conflict (auth_user_id) do update set role = 'admin', is_active = true, updated_at = now()",
    [userId]
  );
  await db.query(
    "insert into public.admin_audit_logs (actor_handle, action, target_type, target_id, details) values ($1, 'super_admin_activated', 'administrator', $2, $3::jsonb)",
    [email, userId, JSON.stringify({ email })]
  );
  return send(res, 200, { ok: true, message: "Super Admin account activated. Sign in to open the dashboard." });
}
async function adminDashboard(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return send(res, 405, { error: "Method not allowed." }); }
  const auth = await requireAdmin(req);
  if (auth.error) return send(res, auth.status, { error: auth.error });
  const db = getAuthPool();
  const [students, courses, enrolments, certificates, recentCourses] = await Promise.all([
    db.query("select count(*)::int as total from public.student_profiles"),
    db.query("select count(*)::int as total, count(*) filter (where active = true)::int as active from public.courses"),
    db.query("select count(*)::int as total, count(*) filter (where status = 'pending')::int as pending, count(*) filter (where status = 'approved')::int as approved, count(*) filter (where status = 'completed')::int as completed from public.enrollments"),
    db.query("select count(*)::int as total from public.student_certificates"),
    db.query("select id, title, level, fee_amount, fee_currency, active from public.courses order by created_at desc limit 8")
  ]);
  await db.query(
    "insert into public.admin_audit_logs (actor_handle, action, target_type, details) values ($1, 'admin_dashboard_viewed', 'dashboard', '{}'::jsonb)",
    [auth.user.email]
  );
  return send(res, 200, {
    authenticated: true,
    administrator: { email: auth.user.email, name: auth.user.name || "Super Admin", role: auth.role },
    metrics: {
      students: Number(students.rows[0]?.total || 0),
      courses: Number(courses.rows[0]?.total || 0),
      active_courses: Number(courses.rows[0]?.active || 0),
      enrolments: Number(enrolments.rows[0]?.total || 0),
      pending_enrolments: Number(enrolments.rows[0]?.pending || 0),
      approved_enrolments: Number(enrolments.rows[0]?.approved || 0),
      completed_enrolments: Number(enrolments.rows[0]?.completed || 0),
      certificates: Number(certificates.rows[0]?.total || 0)
    },
    courses: recentCourses.rows
  });
}
async function publicCourses(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return send(res, 405, { error: "Method not allowed." }); }
  const result = await getAuthPool().query("select id, title, description, level, fee_amount, fee_currency from public.courses where active = true order by title asc");
  return send(res, 200, { courses: result.rows });
}
async function handle(route, req, res) {
  if (route === "student-courses") return publicCourses(req, res);
  if (route === "student-admin-bootstrap") return adminBootstrap(req, res);
  if (route === "student-admin-dashboard") return adminDashboard(req, res);
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return send(res, 405, { error: "Method not allowed." }); }
  const user = await getUser(req);
  if (!user) return send(res, 401, { error: "Please sign in to view your student records." });
  const db = getDataPool();
  if (route === "student-me") {
    const result = await db.query("select full_name, phone from portal_api.get_my_profile($1)", [user.id]);
    return send(res, 200, { authenticated: true, user: { id: user.id, email: user.email, name: user.name || null }, profile: result.rows[0] || null });
  }
  if (route === "student-my-courses") {
    const result = await db.query("select * from portal_api.list_my_enrolments($1)", [user.id]);
    return send(res, 200, { enrolments: result.rows });
  }
  if (route === "student-progress") {
    const result = await db.query("select * from portal_api.list_my_progress($1)", [user.id]);
    return send(res, 200, { progress: result.rows });
  }
  if (route === "student-certificates") {
    const result = await db.query("select * from portal_api.list_my_certificates($1)", [user.id]);
    return send(res, 200, { certificates: result.rows });
  }
  return send(res, 404, { error: "Student portal route not found." });
}
module.exports = { handle };
