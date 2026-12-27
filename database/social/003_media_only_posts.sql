-- Permit media-only posts; the Social API enforces that each post has text or at least one verified media attachment.
alter table public.social_posts drop constraint if exists social_posts_body_check;
alter table public.social_posts add constraint social_posts_body_check check (length(trim(body)) <= 5000);
