-- YSCMT Social moderation foundation.
-- Additive migration: preserves all existing reports and social content.
-- Apply only after reviewing the production backup and migration window.

ALTER TABLE public.social_reports
  ADD COLUMN IF NOT EXISTS reviewed_by uuid,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS moderation_note varchar(1000);

CREATE TABLE IF NOT EXISTS public.social_moderation_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid REFERENCES public.social_reports(id) ON DELETE SET NULL,
  target_type text NOT NULL CHECK (target_type IN ('post','comment','profile')),
  target_id uuid NOT NULL,
  actor_user_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('reviewed','actioned','dismissed')),
  previous_status text NOT NULL CHECK (previous_status IN ('open','reviewed','actioned','dismissed')),
  new_status text NOT NULL CHECK (new_status IN ('open','reviewed','actioned','dismissed')),
  moderation_note varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS social_moderation_audit_created_idx
  ON public.social_moderation_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS social_moderation_audit_report_idx
  ON public.social_moderation_audit_logs (report_id, created_at DESC);

-- Prevent the same account from repeatedly opening identical reports.
-- Different users can still report the same target independently.
CREATE UNIQUE INDEX IF NOT EXISTS social_reports_one_open_per_reporter_target_idx
  ON public.social_reports (reporter_id, target_type, target_id)
  WHERE status = 'open';

REVOKE ALL ON TABLE public.social_moderation_audit_logs FROM PUBLIC;
REVOKE ALL ON TABLE public.social_moderation_audit_logs FROM yscmt_student_app;
GRANT SELECT, INSERT ON TABLE public.social_moderation_audit_logs TO yscmt_student_app;


-- Atomic one-hour submission quota. The counter is server-side only.
CREATE TABLE IF NOT EXISTS public.social_report_rate_limits (
  reporter_id uuid PRIMARY KEY REFERENCES social_auth.user(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  submission_count integer NOT NULL DEFAULT 0 CHECK (submission_count BETWEEN 0 AND 6),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE public.social_report_rate_limits FROM PUBLIC;
REVOKE ALL ON TABLE public.social_report_rate_limits FROM yscmt_student_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.social_report_rate_limits TO yscmt_student_app;
