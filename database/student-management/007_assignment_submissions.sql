-- YSCMT Student Management: assignment submissions (text and HTTPS resource links).
-- Additive only: preserves all existing students, enrolments, assessments and results.
CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL,
  enrolment_id uuid NOT NULL,
  course_id uuid NOT NULL,
  submission_text text NOT NULL DEFAULT '' CHECK (char_length(submission_text) <= 20000),
  resource_url text CHECK (resource_url IS NULL OR char_length(resource_url) <= 2048),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','reviewed')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  UNIQUE (assessment_id, enrolment_id),
  FOREIGN KEY (assessment_id, course_id)
    REFERENCES public.assessments(id, course_id) ON DELETE RESTRICT,
  FOREIGN KEY (enrolment_id, course_id)
    REFERENCES public.enrolments(id, course_id) ON DELETE RESTRICT,
  CHECK (char_length(btrim(submission_text)) > 0 OR resource_url IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS assignment_submissions_status_idx
  ON public.assignment_submissions(status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS assignment_submissions_enrolment_idx
  ON public.assignment_submissions(enrolment_id, submitted_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.assignment_submissions TO yscmt_student_app;
REVOKE ALL ON public.assignment_submissions FROM yscmt_student_auth;
