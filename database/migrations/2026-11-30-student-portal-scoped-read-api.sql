-- YSCMT Student Portal scoped read API
-- Apply only after reviewing this complete migration. Tested on a disposable Neon branch.
-- The data application role receives EXECUTE only; it cannot SELECT legacy student tables.

CREATE ROLE yscmt_portal_api_owner NOLOGIN;
CREATE ROLE yscmt_portal_data_app NOLOGIN;
GRANT yscmt_portal_api_owner TO yscmt_portal_app;
CREATE SCHEMA portal_api AUTHORIZATION yscmt_portal_api_owner;

GRANT USAGE ON SCHEMA public TO yscmt_portal_api_owner;
GRANT SELECT ON public.student_identity_links, public.student_profiles, public.users,
  public.enrollments, public.courses, public.lesson_progress, public.course_lessons,
  public.student_certificates TO yscmt_portal_api_owner;
GRANT USAGE ON SCHEMA portal_api TO yscmt_portal_data_app;

CREATE FUNCTION portal_api.get_my_profile(p_auth_user_id text)
RETURNS TABLE (full_name text, phone text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $fn$
  SELECT COALESCE(NULLIF(sp.full_name, ''), NULLIF(u.name, ''), ''), COALESCE(sp.phone, '')
  FROM public.student_identity_links l
  JOIN public.users u ON u.id = l.legacy_user_id
  LEFT JOIN public.student_profiles sp ON sp.user_id = l.legacy_user_id
  WHERE l.auth_user_id = p_auth_user_id
  LIMIT 1
$fn$;
ALTER FUNCTION portal_api.get_my_profile(text) OWNER TO yscmt_portal_api_owner;
REVOKE ALL ON FUNCTION portal_api.get_my_profile(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION portal_api.get_my_profile(text) TO yscmt_portal_data_app;

CREATE FUNCTION portal_api.list_my_enrolments(p_auth_user_id text)
RETURNS TABLE (enrollment_id uuid, course_id uuid, course_title text, course_description text, course_level text, fee_amount numeric, fee_currency text, enrollment_status text, enrolled_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $fn$
  SELECT e.id, c.id, c.title, c.description, c.level, c.fee_amount, c.fee_currency, e.status, e.enrolled_at
  FROM public.student_identity_links l
  JOIN public.enrollments e ON e.user_id = l.legacy_user_id
  JOIN public.courses c ON c.id = e.course_id
  WHERE l.auth_user_id = p_auth_user_id
  ORDER BY e.enrolled_at DESC
$fn$;
ALTER FUNCTION portal_api.list_my_enrolments(text) OWNER TO yscmt_portal_api_owner;
REVOKE ALL ON FUNCTION portal_api.list_my_enrolments(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION portal_api.list_my_enrolments(text) TO yscmt_portal_data_app;

CREATE FUNCTION portal_api.list_my_progress(p_auth_user_id text)
RETURNS TABLE (course_id uuid, course_title text, lesson_id uuid, lesson_title text, completed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $fn$
  SELECT c.id, c.title, cl.id, cl.title, lp.completed_at
  FROM public.student_identity_links l
  JOIN public.enrollments e ON e.user_id = l.legacy_user_id AND e.status IN ('approved','completed')
  JOIN public.courses c ON c.id = e.course_id
  JOIN public.course_lessons cl ON cl.course_id = c.id AND cl.active = true
  JOIN public.lesson_progress lp ON lp.lesson_id = cl.id AND lp.user_id = l.legacy_user_id
  WHERE l.auth_user_id = p_auth_user_id
  ORDER BY c.title, cl.sort_order, lp.completed_at DESC
$fn$;
ALTER FUNCTION portal_api.list_my_progress(text) OWNER TO yscmt_portal_api_owner;
REVOKE ALL ON FUNCTION portal_api.list_my_progress(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION portal_api.list_my_progress(text) TO yscmt_portal_data_app;

CREATE FUNCTION portal_api.list_my_certificates(p_auth_user_id text)
RETURNS TABLE (certificate_code text, course_title text, student_name text, issued_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $fn$
  SELECT sc.certificate_code, sc.course_title, sc.student_name, sc.issued_at
  FROM public.student_identity_links l
  JOIN public.student_certificates sc ON sc.user_id = l.legacy_user_id
  WHERE l.auth_user_id = p_auth_user_id
  ORDER BY sc.issued_at DESC
$fn$;
ALTER FUNCTION portal_api.list_my_certificates(text) OWNER TO yscmt_portal_api_owner;
REVOKE ALL ON FUNCTION portal_api.list_my_certificates(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION portal_api.list_my_certificates(text) TO yscmt_portal_data_app;
