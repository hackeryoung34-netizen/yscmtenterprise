-- YSCMT Student Management: quizzes, attempts and grading support.
-- Additive migration. Existing student/course/assessment/result/certificate records are preserved.
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS passing_score numeric(5,2) NOT NULL DEFAULT 50
    CHECK (passing_score >= 0 AND passing_score <= 100),
  ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 1
    CHECK (max_attempts BETWEEN 1 AND 10),
  ADD COLUMN IF NOT EXISTS time_limit_minutes integer
    CHECK (time_limit_minutes IS NULL OR time_limit_minutes BETWEEN 1 AND 240);

CREATE TABLE IF NOT EXISTS public.assessment_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES public.assessments(id) ON DELETE RESTRICT,
  question_text text NOT NULL CHECK (char_length(btrim(question_text)) BETWEEN 2 AND 2000),
  points numeric(8,2) NOT NULL DEFAULT 1 CHECK (points > 0),
  position integer NOT NULL CHECK (position BETWEEN 1 AND 50),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, assessment_id),
  UNIQUE (assessment_id, position)
);
CREATE INDEX IF NOT EXISTS assessment_questions_assessment_idx
  ON public.assessment_questions(assessment_id, position);

CREATE TABLE IF NOT EXISTS public.assessment_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.assessment_questions(id) ON DELETE RESTRICT,
  option_text text NOT NULL CHECK (char_length(btrim(option_text)) BETWEEN 1 AND 500),
  is_correct boolean NOT NULL DEFAULT false,
  position integer NOT NULL CHECK (position BETWEEN 1 AND 6),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, question_id),
  UNIQUE (question_id, position)
);
CREATE INDEX IF NOT EXISTS assessment_options_question_idx
  ON public.assessment_options(question_id, position);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL,
  enrolment_id uuid NOT NULL,
  course_id uuid NOT NULL,
  attempt_number integer NOT NULL CHECK (attempt_number BETWEEN 1 AND 10),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','graded')),
  score numeric(8,2) NOT NULL CHECK (score >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assessment_id, enrolment_id, attempt_number),
  UNIQUE (id, assessment_id),
  FOREIGN KEY (assessment_id, course_id)
    REFERENCES public.assessments(id, course_id) ON DELETE RESTRICT,
  FOREIGN KEY (enrolment_id, course_id)
    REFERENCES public.enrolments(id, course_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS quiz_attempts_enrolment_idx
  ON public.quiz_attempts(enrolment_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS public.quiz_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL,
  assessment_id uuid NOT NULL,
  question_id uuid NOT NULL,
  option_id uuid NOT NULL,
  points_awarded numeric(8,2) NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (attempt_id, assessment_id)
    REFERENCES public.quiz_attempts(id, assessment_id) ON DELETE RESTRICT,
  FOREIGN KEY (question_id, assessment_id)
    REFERENCES public.assessment_questions(id, assessment_id) ON DELETE RESTRICT,
  FOREIGN KEY (option_id, question_id)
    REFERENCES public.assessment_options(id, question_id) ON DELETE RESTRICT,
  UNIQUE (attempt_id, question_id)
);
CREATE INDEX IF NOT EXISTS quiz_answers_attempt_idx ON public.quiz_answers(attempt_id);

GRANT SELECT, INSERT, UPDATE ON public.assessments,
  public.assessment_questions, public.assessment_options,
  public.quiz_attempts, public.quiz_answers TO yscmt_student_app;
GRANT SELECT ON public.assessments, public.assessment_questions,
  public.assessment_options, public.quiz_attempts, public.quiz_answers
  TO yscmt_student_app;
REVOKE ALL ON public.assessment_questions, public.assessment_options,
  public.quiz_attempts, public.quiz_answers FROM yscmt_student_auth;
