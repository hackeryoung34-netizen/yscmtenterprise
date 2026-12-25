-- YSCMT Student Portal Better Auth schema
-- Applied to Neon Production: project plain-shadow-37430540,
-- branch br-dark-mouse-bg6x7ew2, database yscmt_students.
-- Authentication data is isolated in student_auth; student profile data stays in public.
-- The application role receives DML only on student_auth tables and column-scoped
-- access to public.students (email/id/status/auth_user_id).

CREATE UNIQUE INDEX IF NOT EXISTS students_email_unique_lower_idx
  ON public.students(lower(email))
  WHERE email IS NOT NULL AND btrim(email) <> '';

CREATE SCHEMA IF NOT EXISTS student_auth;

CREATE TABLE IF NOT EXISTS student_auth."user" (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL DEFAULT false,
  image text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "studentId" uuid UNIQUE REFERENCES public.students(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS student_auth."session" (
  id uuid PRIMARY KEY,
  "expiresAt" timestamptz NOT NULL,
  token text NOT NULL UNIQUE,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" uuid NOT NULL REFERENCES student_auth."user"(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS student_auth_session_user_idx
  ON student_auth."session"("userId");

CREATE TABLE IF NOT EXISTS student_auth."account" (
  id uuid PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" uuid NOT NULL REFERENCES student_auth."user"(id) ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  UNIQUE ("providerId", "accountId")
);
CREATE INDEX IF NOT EXISTS student_auth_account_user_idx
  ON student_auth."account"("userId");

CREATE TABLE IF NOT EXISTS student_auth."verification" (
  id uuid PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_auth_verification_identifier_idx
  ON student_auth."verification"(identifier);

GRANT USAGE ON SCHEMA student_auth TO yscmt_student_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA student_auth
  TO yscmt_student_auth;
GRANT USAGE ON SCHEMA public TO yscmt_student_auth;
GRANT SELECT (id, email, full_name, status, auth_user_id) ON public.students
  TO yscmt_student_auth;
GRANT UPDATE (auth_user_id) ON public.students TO yscmt_student_auth;

ALTER ROLE yscmt_student_auth IN DATABASE yscmt_students
  SET search_path TO student_auth, public;
