-- Allow a student to enrol in the same course more than once.
-- Each enrolment remains a distinct record; attendance, results and certificates
-- continue to reference the exact enrolment UUID.
-- Applied transactionally to Neon project plain-shadow-37430540, database yscmt_students,
-- development branch br-withered-leaf-bgqns6x6 on 25 December 2026.

BEGIN;

ALTER TABLE public.enrolments
  ADD COLUMN attempt_number integer;

WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY student_id, course_id
           ORDER BY enrolled_at, id
         )::integer AS attempt_number
  FROM public.enrolments
)
UPDATE public.enrolments AS e
SET attempt_number = ranked.attempt_number
FROM ranked
WHERE ranked.id = e.id;

ALTER TABLE public.enrolments
  ALTER COLUMN attempt_number SET NOT NULL,
  ALTER COLUMN attempt_number SET DEFAULT 1,
  ADD CONSTRAINT enrolments_attempt_number_positive
    CHECK (attempt_number > 0);

-- The previous UNIQUE(student_id, course_id) rule blocked retakes.
ALTER TABLE public.enrolments
  DROP CONSTRAINT enrolments_student_id_course_id_key;

ALTER TABLE public.enrolments
  ADD CONSTRAINT enrolments_student_course_attempt_key
  UNIQUE (student_id, course_id, attempt_number);

-- Serialize attempt-number allocation per student/course pair. This protects
-- concurrent enrolment requests from assigning the same attempt number.
CREATE OR REPLACE FUNCTION public.assign_enrolment_attempt_number()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(
    hashtextextended(NEW.student_id::text || ':' || NEW.course_id::text, 0)
  );

  SELECT COALESCE(MAX(attempt_number), 0) + 1
    INTO NEW.attempt_number
  FROM public.enrolments
  WHERE student_id = NEW.student_id
    AND course_id = NEW.course_id;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enrolments_assign_attempt_number
BEFORE INSERT ON public.enrolments
FOR EACH ROW
EXECUTE FUNCTION public.assign_enrolment_attempt_number();

COMMIT;
