alter table public.social_post_media drop constraint if exists social_post_media_content_type_check;
alter table public.social_post_media add constraint social_post_media_content_type_check check (content_type in ('image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'));
