create table if not exists public.assignment_submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.assignment_submissions(id) on delete cascade,
  object_key text not null unique,
  original_filename text not null,
  content_type text not null check (content_type in ('application/pdf','image/jpeg','image/png')),
  file_size_bytes integer not null check (file_size_bytes between 1 and 5242880),
  uploaded_by uuid not null,
  created_at timestamptz not null default now(),
  constraint assignment_submission_files_filename_check check (char_length(original_filename) between 1 and 180)
);
create index if not exists assignment_submission_files_submission_idx on public.assignment_submission_files(submission_id, created_at);
grant select, insert, delete on public.assignment_submission_files to yscmt_student_app;
revoke all on public.assignment_submission_files from yscmt_student_auth;