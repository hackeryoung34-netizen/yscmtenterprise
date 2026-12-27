-- YSCMT Social initial schema. Additive migration; does not alter Student Portal tables.
create schema if not exists social_auth;
create table if not exists social_auth."user" (
 "id" uuid primary key, "name" text not null, "email" text not null unique,
 "emailVerified" boolean not null default false, "image" text,
 "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now()
);
create table if not exists social_auth.session (
 "id" uuid primary key, "expiresAt" timestamptz not null, "token" text not null unique,
 "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now(),
 "ipAddress" text, "userAgent" text, "userId" uuid not null references social_auth."user"("id") on delete cascade
);
create index if not exists social_auth_session_user_idx on social_auth.session("userId");
create table if not exists social_auth.account (
 "id" uuid primary key, "accountId" text not null, "providerId" text not null,
 "userId" uuid not null references social_auth."user"("id") on delete cascade,
 "accessToken" text, "refreshToken" text, "idToken" text,
 "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz,
 "scope" text, "password" text,
 "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now()
);
create index if not exists social_auth_account_user_idx on social_auth.account("userId");
create table if not exists social_auth.verification (
 "id" uuid primary key, "identifier" text not null, "value" text not null,
 "expiresAt" timestamptz not null, "createdAt" timestamptz not null default now(),
 "updatedAt" timestamptz not null default now()
);
create index if not exists social_auth_verification_identifier_idx on social_auth.verification("identifier");
create table if not exists public.social_profiles (
 user_id uuid primary key references social_auth."user"("id") on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
 bio varchar(240) not null default '', created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.social_posts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references social_auth."user"("id") on delete cascade,
 body varchar(5000) not null check (length(trim(body)) between 1 and 5000),
 visibility text not null default 'public' check (visibility in ('public','followers')),
 status text not null default 'published' check (status in ('published','hidden','removed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists social_posts_feed_idx on public.social_posts(status,visibility,created_at desc);
create index if not exists social_posts_user_idx on public.social_posts(user_id,created_at desc);
create table if not exists public.social_comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.social_posts(id) on delete cascade,
 user_id uuid not null references social_auth."user"("id") on delete cascade,
 body varchar(1500) not null check(length(trim(body)) between 1 and 1500),
 status text not null default 'published' check(status in ('published','hidden','removed')),
 created_at timestamptz not null default now()
);
create index if not exists social_comments_post_idx on public.social_comments(post_id,created_at);
create table if not exists public.social_reactions (
 post_id uuid not null references public.social_posts(id) on delete cascade,
 user_id uuid not null references social_auth."user"("id") on delete cascade,
 reaction text not null default 'like' check(reaction in ('like','love','celebrate','support')),
 created_at timestamptz not null default now(), primary key(post_id,user_id)
);
create table if not exists public.social_follows (
 follower_id uuid not null references social_auth."user"("id") on delete cascade,
 followed_id uuid not null references social_auth."user"("id") on delete cascade,
 created_at timestamptz not null default now(),
 primary key(follower_id,followed_id), check(follower_id<>followed_id)
);
create table if not exists public.social_reports (
 id uuid primary key default gen_random_uuid(),
 reporter_id uuid not null references social_auth."user"("id") on delete cascade,
 target_type text not null check(target_type in ('post','comment','profile')),
 target_id uuid not null, reason text not null check(length(trim(reason)) between 3 and 500),
 status text not null default 'open' check(status in ('open','reviewed','actioned','dismissed')),
 created_at timestamptz not null default now()
);
create index if not exists social_reports_status_idx on public.social_reports(status,created_at desc);
create table if not exists public.social_blocks (
 blocker_id uuid not null references social_auth."user"("id") on delete cascade,
 blocked_id uuid not null references social_auth."user"("id") on delete cascade,
 created_at timestamptz not null default now(), primary key(blocker_id,blocked_id),
 check(blocker_id<>blocked_id)
);
