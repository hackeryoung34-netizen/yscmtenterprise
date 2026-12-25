-- Run after the Neon role yscmt_student_app has been created and scoped
-- to database yscmt_students with read_write access.
-- This intentionally prevents application-level hard deletion and keeps
-- student audit history append-only for the application role.
REVOKE DELETE ON ALL TABLES IN SCHEMA public FROM yscmt_student_app;
REVOKE UPDATE, DELETE ON TABLE public.student_admin_audit_logs FROM yscmt_student_app;
