-- Enforce that a certificate references the exact student/course pair on its enrolment.
ALTER TABLE public.enrolments
  ADD CONSTRAINT enrolments_id_course_student_key UNIQUE (id, course_id, student_id);
ALTER TABLE public.certificates
  DROP CONSTRAINT certificates_enrolment_id_course_id_fkey;
ALTER TABLE public.certificates
  ADD CONSTRAINT certificates_enrolment_course_student_fkey
  FOREIGN KEY (enrolment_id, course_id, student_id)
  REFERENCES public.enrolments(id, course_id, student_id)
  ON DELETE RESTRICT;
