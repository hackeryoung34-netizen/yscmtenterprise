const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set(["open", "reviewed", "actioned", "dismissed"]);

function send(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.send(JSON.stringify(body));
}

async function handler(req, res, { centralAdminAuth, getRevenueSql, getStudentSql }) {
  if (!["GET", "PATCH"].includes(req.method)) {
    res.setHeader("Allow", "GET, PATCH");
    return send(res, 405, { error: "Method not allowed." });
  }

  // Authenticate against the Central Admin identity and role database first.
  let auth;
  try {
    auth = await centralAdminAuth(req, getRevenueSql());
  } catch (error) {
    console.error("[Social moderation auth]", error && error.message ? error.message : "Authorization unavailable");
    return send(res, 503, { error: "Administrator authorization is temporarily unavailable." });
  }
  if (auth.error) return send(res, auth.status, { error: auth.error });
  if (auth.role !== "super_admin") {
    return send(res, 403, { error: "Only the Super Admin can access Social Moderation." });
  }

  let db;
  try {
    db = getStudentSql();
    if (req.method === "GET") {
      const requested = typeof req.query?.status === "string" ? req.query.status : "open";
      if (requested !== "all" && !STATUSES.has(requested)) {
        return send(res, 400, { error: "Choose a valid report status." });
      }
      const limit = Math.max(1, Math.min(50, Number.parseInt(req.query?.limit, 10) || 25));
      const offset = Math.max(0, Math.min(10000, Number.parseInt(req.query?.offset, 10) || 0));
      const rows = await db`
        SELECT r.id::text AS id, r.target_type, r.target_id::text AS target_id,
          r.reason, r.status, r.created_at, r.reviewed_at, r.moderation_note,
          r.reporter_id::text AS reporter_id,
          COALESCE(LEFT(p.body, 500), LEFT(c.body, 500), pr.username) AS target_preview,
          COALESCE(p.user_id, c.user_id, pr.user_id)::text AS target_owner_id
        FROM public.social_reports r
        LEFT JOIN public.social_posts p
          ON r.target_type = 'post' AND p.id = r.target_id
        LEFT JOIN public.social_comments c
          ON r.target_type = 'comment' AND c.id = r.target_id
        LEFT JOIN public.social_profiles pr
          ON r.target_type = 'profile' AND pr.user_id = r.target_id
        WHERE (${requested} = 'all' OR r.status = ${requested})
        ORDER BY r.created_at DESC
        LIMIT ${limit} OFFSET ${offset}`;
      return send(res, 200, { reports: rows, limit, offset });
    }

    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const reportId = typeof body.report_id === "string" ? body.report_id.trim() : "";
    const status = typeof body.status === "string" ? body.status.trim() : "";
    const note = typeof body.moderation_note === "string" ? body.moderation_note.trim() : "";
    if (!UUID.test(reportId)) return send(res, 400, { error: "A valid report ID is required." });
    if (!["reviewed", "actioned", "dismissed"].includes(status)) {
      return send(res, 400, { error: "Choose reviewed, actioned or dismissed." });
    }
    if (note.length > 1000) return send(res, 400, { error: "The moderation note must be 1,000 characters or fewer." });

    // Lock and update the report, then write its audit record in the same SQL statement.
    // Actor identity comes only from the verified Central Admin session.
    const result = await db`
      WITH selected AS MATERIALIZED (
        SELECT id, target_type, target_id, status
        FROM public.social_reports
        WHERE id = ${reportId}::uuid
        FOR UPDATE
      ),
      changed AS (
        UPDATE public.social_reports r
        SET status = ${status},
            reviewed_by = ${auth.user.id}::uuid,
            reviewed_at = now(),
            moderation_note = NULLIF(${note}, '')
        FROM selected s
        WHERE r.id = s.id
        RETURNING r.id, r.target_type, r.target_id, s.status AS previous_status,
          r.status AS new_status, r.moderation_note
      ),
      audited AS (
        INSERT INTO public.social_moderation_audit_logs
          (report_id, target_type, target_id, actor_user_id, action,
           previous_status, new_status, moderation_note)
        SELECT id, target_type, target_id, ${auth.user.id}::uuid, ${status},
          previous_status, new_status, moderation_note
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS report_id, changed.previous_status,
        changed.new_status, audited.id::text AS audit_id
      FROM changed CROSS JOIN audited`;
    if (!result.length) return send(res, 404, { error: "The report was not found." });
    return send(res, 200, { updated: true, ...result[0] });
  } catch (error) {
    console.error("[YSCMT Social moderation]", error && error.message ? error.message : "Request failed");
    return send(res, 503, { error: "Social Moderation is temporarily unavailable. Check that its database migration has been applied." });
  }
}

module.exports = { handler };
