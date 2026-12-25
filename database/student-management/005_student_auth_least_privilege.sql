-- Least-privilege access for Better Auth to link pre-created student records.
-- Applied to Neon Production: project plain-shadow-37430540,
-- database yscmt_students, branch br-dark-mouse-bg6x7ew2.
-- The auth role must not read student phone numbers or modify profile fields.

GRANT USAGE ON SCHEMA public TO yscmt_student_auth;

GRANT SELECT (id, full_name, email, status, auth_user_id)
  ON TABLE public.students TO yscmt_student_auth;

GRANT UPDATE (auth_user_id, updated_at)
  ON TABLE public.students TO yscmt_student_auth;
