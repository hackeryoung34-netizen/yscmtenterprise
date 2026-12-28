-- YSCMT Creator Monetization: 100k verified follower eligibility and 50/50 revenue share.
-- Apply to the production YSCMT social database.
CREATE TABLE IF NOT EXISTS public.social_creator_applications (
  user_id uuid PRIMARY KEY REFERENCES social_auth."user"(id) ON DELETE CASCADE,
  follower_count_at_application bigint NOT NULL CHECK (follower_count_at_application >= 100000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','suspended')),
  revenue_share_percent numeric(5,2) NOT NULL DEFAULT 50.00 CHECK (revenue_share_percent = 50.00),
  applied_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  review_note text
);
CREATE TABLE IF NOT EXISTS public.social_creator_revenue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES social_auth."user"(id) ON DELETE RESTRICT,
  source text NOT NULL CHECK (source IN ('advertising','sponsorship','other')),
  source_reference text NOT NULL UNIQUE,
  gross_amount_minor bigint NOT NULL CHECK (gross_amount_minor > 0),
  creator_share_minor bigint NOT NULL CHECK (creator_share_minor = floor(gross_amount_minor * 0.50)),
  currency char(3) NOT NULL DEFAULT 'NGN',
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','reversed')),
  period_start date,
  period_end date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end IS NULL OR period_start IS NULL OR period_end >= period_start)
);
CREATE INDEX IF NOT EXISTS social_creator_revenue_creator_idx ON public.social_creator_revenue(creator_id, created_at DESC);
CREATE TABLE IF NOT EXISTS public.social_creator_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES social_auth."user"(id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL DEFAULT 'NGN',
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','paid','rejected','cancelled')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  payout_reference text UNIQUE,
  admin_note text
);
CREATE INDEX IF NOT EXISTS social_creator_payouts_creator_idx ON public.social_creator_payouts(creator_id, requested_at DESC);
