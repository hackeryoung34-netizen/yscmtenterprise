-- YSCMT Student Management initial schema
-- Applied to Neon project plain-shadow-37430540, database yscmt_students.
-- PostgreSQL 18. Server-side access only.

CREATE TABLE public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE,
  student_number text NOT NULL UNIQUE,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 160),
  email text,
  phone text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email IS NULL OR char_length(email) <= 254),
  CHECK (phone IS NULL OR char_length(phone) <= 32)
);
CREATE INDEX students_status_idx ON public.students(status);
CREATE INDEX students_full_name_idx ON public.students(lower(full_name));
CREATE INDEX students_email_idx ON public.students(lower(email)) WHERE email IS NOT NULL;

CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_code text NOT NULL UNIQUE CHECK (char_length(btrim(course_code)) BETWEEN 2 AND 40),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX courses_status_title_idx ON public.courses(status, lower(title));

CREATE TABLE public.enrolments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','completed','withdrawn')),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (student_id, course_id),
  UNIQUE (id, course_id),
  UNIQUE (id, course_id, student_id),
  CHECK ((status = 'completed' AND completed_at IS NOT NULL) OR (status <> 'completed' AND completed_at IS NULL))
);
CREATE INDEX enrolments_student_status_idx ON public.enrolments(student_id, status);
CREATE INDEX enrolments_course_status_idx ON public.enrolments(course_id, status);

CREATE TABLE public.class_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, course_id),
  CHECK (ends_at > starts_at)
);
CREATE INDEX class_sessions_course_start_idx ON public.class_sessions(course_id, starts_at DESC);

CREATE TABLE public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  enrolment_id uuid NOT NULL,
  course_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('present','absent','late','excused')),
  recorded_by uuid NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (session_id, course_id) REFERENCES public.class_sessions(id, course_id) ON DELETE RESTRICT,
  FOREIGN KEY (enrolment_id, course_id) REFERENCES public.enrolments(id, course_id) ON DELETE RESTRICT,
  UNIQUE (session_id, enrolment_id)
);
CREATE INDEX attendance_session_status_idx ON public.attendance_records(session_id, status);

CREATE TABLE public.assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
  assessment_type text NOT NULL CHECK (assessment_type IN ('quiz','assignment','exam')),
  max_score numeric(8,2) NOT NULL CHECK (max_score > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, course_id)
);
CREATE INDEX assessments_course_status_idx ON public.assessments(course_id, status);

CREATE TABLE public.assessment_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL,
  enrolment_id uuid NOT NULL,
  course_id uuid NOT NULL,
  score numeric(8,2) NOT NULL CHECK (score >= 0),
  graded_by uuid NOT NULL,
  feedback text NOT NULL DEFAULT '',
  graded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (assessment_id, course_id) REFERENCES public.assessments(id, course_id) ON DELETE RESTRICT,
  FOREIGN KEY (enrolment_id, course_id) REFERENCES public.enrolments(id, course_id) ON DELETE RESTRICT,
  UNIQUE (assessment_id, enrolment_id)
);
CREATE INDEX assessment_results_assessment_idx ON public.assessment_results(assessment_id);
CREATE INDEX assessment_results_enrolment_idx ON public.assessment_results(enrolment_id);

CREATE TABLE public.certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrolment_id uuid NOT NULL UNIQUE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  certificate_number text NOT NULL UNIQUE,
  verification_code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','revoked')),
  issued_by uuid NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  FOREIGN KEY (enrolment_id, course_id, student_id) REFERENCES public.enrolments(id, course_id, student_id) ON DELETE RESTRICT,
  CHECK ((status = 'revoked' AND revoked_at IS NOT NULL) OR (status = 'issued' AND revoked_at IS NULL))
);
CREATE INDEX certificates_student_course_idx ON public.certificates(student_id, course_id);

CREATE TABLE public.student_admin_audit_logs (
  id bigserial PRIMARY KEY,
  actor_user_id uuid NOT NULL,
  action text NOT NULL CHECK (char_length(btrim(action)) BETWEEN 2 AND 100),
  entity_type text NOT NULL CHECK (entity_type IN ('student','course','enrolment','class_session','attendance','assessment','assessment_result','certificate')),
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX student_audit_created_idx ON public.student_admin_audit_logs(created_at DESC);
CREATE INDEX student_audit_entity_idx ON public.student_admin_audit_logs(entity_type, entity_id, created_at DESC);
