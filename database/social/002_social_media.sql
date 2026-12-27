-- YSCMT Social media support. Additive and safe to re-run.
alter table public.social_profiles
  add column if not exists avatar_object_key text,
  add column if not exists cover_object_key text;

create table if not exists public.social_post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  user_id uuid not null references social_auth."user"("id") on delete cascade,
  object_key text not null unique,
  media_type text not null check (media_type in ('image','video')),
  content_type text not null check (content_type in ('image/jpeg','image/png','image/webp','video/mp4','video/webm')),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 52428800),
  created_at timestamptz not null default now()
);

create index if not exists social_post_media_post_idx
  on public.social_post_media(post_id, created_at);
