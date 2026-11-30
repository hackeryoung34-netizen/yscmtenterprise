-- YSCMT Student Portal authentication foundation.
-- Apply only to the dedicated Neon database: yscmt_student_portal.
-- This migration intentionally does not modify legacy public.users or its ownership IDs.
-- Table/column names match Better Auth's PostgreSQL adapter defaults.

CREATE TABLE IF NOT EXISTS public."user" (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL DEFAULT false,
  image text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.session (
  id text PRIMARY KEY,
  "expiresAt" timestamptz NOT NULL,
  token text NOT NULL UNIQUE,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS session_user_id_idx ON public.session("userId");
CREATE INDEX IF NOT EXISTS session_expires_at_idx ON public.session("expiresAt");

CREATE TABLE IF NOT EXISTS public.account (
  id text PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS account_user_id_idx ON public.account("userId");
CREATE UNIQUE INDEX IF NOT EXISTS account_provider_identity_idx ON public.account("providerId","accountId");

CREATE TABLE IF NOT EXISTS public.verification (
  id text PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON public.verification(identifier);
CREATE INDEX IF NOT EXISTS verification_expires_at_idx ON public.verification("expiresAt");

-- Explicit one-to-one bridge: never link accounts by a browser-supplied email.
CREATE TABLE IF NOT EXISTS public.student_identity_links (
  auth_user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
  legacy_user_id text NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  linked_at timestamptz NOT NULL DEFAULT now()
);

-- Claim tokens are random, single-use, expiring; only SHA-256 hashes are stored.
CREATE TABLE IF NOT EXISTS public.student_account_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  issued_by_legacy_user_id text REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT student_account_claim_hash_format CHECK (token_hash ~ '^[a-f0-9]{64}$')
);
CREATE INDEX IF NOT EXISTS student_account_claims_legacy_user_idx ON public.student_account_claims(legacy_user_id);
CREATE INDEX IF NOT EXISTS student_account_claims_expiry_idx ON public.student_account_claims(expires_at) WHERE consumed_at IS NULL;

-- Role is always read and enforced server-side. No admin role is pre-seeded.
CREATE TABLE IF NOT EXISTS public.student_portal_roles (
  auth_user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'student',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_portal_role_allowed CHECK (role IN ('student','teacher','admin'))
);
CREATE INDEX IF NOT EXISTS student_portal_roles_role_active_idx ON public.student_portal_roles(role,is_active);

-- Keep claim and role data inaccessible to anonymous/public clients.
REVOKE ALL ON public."user", public.session, public.account, public.verification,
  public.student_identity_links, public.student_account_claims, public.student_portal_roles
  FROM PUBLIC;
