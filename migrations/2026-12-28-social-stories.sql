-- YSCMT Stories: 24-hour image/video stories with privacy-aware visibility and unique views.
-- Apply to the YSCMT social database after reviewing the target branch.
CREATE TABLE IF NOT EXISTS public.social_stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES social_auth."user"(id) ON DELETE CASCADE,
  object_key text NOT NULL UNIQUE,
  media_type text NOT NULL CHECK (media_type IN ('image','video')),
  content_type text NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 1073741824),
  caption varchar(280) NOT NULL DEFAULT '',
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','followers')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);
CREATE INDEX IF NOT EXISTS social_stories_expiry_idx ON public.social_stories (expires_at);
CREATE INDEX IF NOT EXISTS social_stories_user_expiry_idx ON public.social_stories (user_id, expires_at DESC);

CREATE TABLE IF NOT EXISTS public.social_story_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL REFERENCES public.social_stories(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES social_auth."user"(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT social_story_views_story_viewer_key UNIQUE (story_id, viewer_id)
);
CREATE INDEX IF NOT EXISTS social_story_views_story_idx ON public.social_story_views (story_id, viewed_at DESC);
