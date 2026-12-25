const { randomUUID } = require("node:crypto");
const { getStudentSql } = require("./student-db");

function send(res, status, body) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  return res.send(JSON.stringify(body));
}

function clean(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validEmail(value) {
  return value === null || value === "" ||
    (typeof value === "string" && value.length <= 254 && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(value));
}

function validPhone(value) {
  return value === null || value === "" ||
    (typeof value === "string" && value.length <= 32 && /^[+0-9()\\s.-]{5,32}$/.test(value));
}

function validUuid(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function objectBody(req) {
  return req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : null;
}

async function authorize(req, res, centralAdminAuth, getRevenueSql) {
  const auth = await centralAdminAuth(req, getRevenueSql());
  if (auth.error) {
    send(res, auth.status, { error: auth.error });
    return null;
  }
  if (auth.role !== "super_admin") {
    send(res, 403, { error: "Only the Super Admin can manage student records." });
    return null;
  }
  return auth;
}

async function listStudents(req, res, sql) {
  const q = clean(req.query && req.query.q, 100);
  const status = clean(req.query && req.query.status, 20);
  const page = Math.max(1, Math.min(10000, Number.parseInt(req.query && req.query.page, 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(req.query && req.query.limit, 10) || 25));
  if (status && !["active", "inactive", "suspended"].includes(status)) {
    return send(res, 400, { error: "Invalid student status." });
  }
  const rows = await sql`select id::text as id,student_number,full_name,email,phone,status,created_at,updated_at
    from public.students
    where (${status || null}::text is null or status=${status || null})
      and (${q || null}::text is null or full_name ilike ('%'||${q || null}||'%')
        or email ilike ('%'||${q || null}||'%') or student_number ilike ('%'||${q || null}||'%'))
    order by created_at desc,id desc
    limit ${limit} offset ${(page - 1) * limit}`;
  return send(res, 200, { students: rows, page, limit });
}

async function createStudent(req, res, sql, actorId) {
  const body = objectBody(req);
  if (!body) return send(res, 400, { error: "A JSON object is required." });
  const allowed = new Set(["full_name", "email", "phone"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) {
    return send(res, 400, { error: "The request contains unsupported fields." });
  }
  const fullName = clean(body.full_name, 160);
  if (body.email !== undefined && body.email !== null && typeof body.email !== "string") return send(res, 400, { error: "Email must be text." });
  if (body.phone !== undefined && body.phone !== null && typeof body.phone !== "string") return send(res, 400, { error: "Phone must be text." });
  const email = body.email === undefined || body.email === null ? null : clean(body.email, 254);
  const phone = body.phone === undefined || body.phone === null ? null : clean(body.phone, 32);
  if (fullName.length < 2) return send(res, 400, { error: "Enter the student's full name." });
  if (!validEmail(email)) return send(res, 400, { error: "Enter a valid email address." });
  if (!validPhone(phone)) return send(res, 400, { error: "Enter a valid phone number." });

  const studentNumber = "YSCMT-" + new Date().getUTCFullYear() + "-" + randomUUID().slice(0, 8).toUpperCase();
  const rows = await sql`with created as (
      insert into public.students(student_number,full_name,email,phone)
      values(${studentNumber},${fullName},${email || null},${phone || null})
      returning id,student_number,full_name,email,phone,status,created_at,updated_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${actorId}::uuid,'student.created','student',id,
        jsonb_build_object('changed_fields',jsonb_build_array('full_name','email','phone'))
      from created returning id
    )
    select created.* from created`;
  return send(res, 201, { student: rows[0] });
}

async function readOrUpdateStudent(req, res, sql, actorId) {
  const id = clean(req.query && req.query.id, 36);
  if (!validUuid(id)) return send(res, 400, { error: "A valid student ID is required in the id query parameter." });
  if (req.method === "GET") {
    const rows = await sql`select id::text as id,student_number,full_name,email,phone,status,created_at,updated_at
      from public.students where id=${id}::uuid limit 1`;
    if (!rows[0]) return send(res, 404, { error: "Student not found." });
    return send(res, 200, { student: rows[0] });
  }
  if (req.method !== "PATCH") {
    res.setHeader("Allow", "GET, PATCH");
    return send(res, 405, { error: "Method not allowed." });
  }
  const body = objectBody(req);
  if (!body) return send(res, 400, { error: "A JSON object is required." });
  const allowed = new Set(["full_name", "email", "phone", "status"]);
  const keys = Object.keys(body);
  if (!keys.length || keys.some((key) => !allowed.has(key))) {
    return send(res, 400, { error: "Provide supported student fields to update." });
  }
  const fullName = body.full_name === undefined ? null : clean(body.full_name, 160);
  if (body.email !== undefined && body.email !== null && typeof body.email !== "string") return send(res, 400, { error: "Email must be text." });
  if (body.phone !== undefined && body.phone !== null && typeof body.phone !== "string") return send(res, 400, { error: "Phone must be text." });
  const email = body.email === undefined ? null : (body.email === null ? null : clean(body.email, 254));
  const phone = body.phone === undefined ? null : (body.phone === null ? null : clean(body.phone, 32));
  const status = body.status === undefined ? null : clean(body.status, 20);
  if (body.full_name !== undefined && fullName.length < 2) return send(res, 400, { error: "Full name must contain at least 2 characters." });
  if (body.email !== undefined && !validEmail(email)) return send(res, 400, { error: "Enter a valid email address." });
  if (body.phone !== undefined && !validPhone(phone)) return send(res, 400, { error: "Enter a valid phone number." });
  if (body.status !== undefined && !["active", "inactive", "suspended"].includes(status)) {
    return send(res, 400, { error: "Invalid student status." });
  }

  const rows = await sql`with updated as (
      update public.students set
        full_name=case when ${body.full_name !== undefined} then ${fullName} else full_name end,
        email=case when ${body.email !== undefined} then ${email} else email end,
        phone=case when ${body.phone !== undefined} then ${phone} else phone end,
        status=case when ${body.status !== undefined} then ${status} else status end,
        updated_at=now()
      where id=${id}::uuid
      returning id,student_number,full_name,email,phone,status,created_at,updated_at
    ), logged as (
      insert into public.student_admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      select ${actorId}::uuid,'student.updated','student',id,
        jsonb_build_object('changed_fields',${JSON.stringify(keys)}::jsonb)
      from updated returning id
    )
    select updated.* from updated`;
  if (!rows[0]) return send(res, 404, { error: "Student not found." });
  return send(res, 200, { student: rows[0] });
}

async function handler(req, res, dependencies) {
  const { centralAdminAuth, getRevenueSql } = dependencies;
  try {
    const auth = await authorize(req, res, centralAdminAuth, getRevenueSql);
    if (!auth) return;
    const sql = getStudentSql();
    if (req.query && req.query.id) {
      if (req.method !== "GET" && req.method !== "PATCH") {
        res.setHeader("Allow", "GET, PATCH");
        return send(res, 405, { error: "Method not allowed." });
      }
      return await readOrUpdateStudent(req, res, sql, auth.user.id);
    }
    if (req.method === "GET") return await listStudents(req, res, sql);
    if (req.method === "POST") return await createStudent(req, res, sql, auth.user.id);
    res.setHeader("Allow", "GET, POST");
    return send(res, 405, { error: "Method not allowed." });
  } catch (error) {
    if (error && error.code === "STUDENT_DATABASE_NOT_CONFIGURED") {
      return send(res, 503, { error: "Student Management is not connected yet. The dedicated student database configuration is required." });
    }
    if (error && error.code === "23505") return send(res, 409, { error: "A conflicting student record already exists." });
    return send(res, 503, { error: "Student Management is temporarily unavailable." });
  }
}

module.exports = { handler };
