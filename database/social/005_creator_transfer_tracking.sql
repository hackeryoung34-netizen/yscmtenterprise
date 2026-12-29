-- YSCMT creator transfer tracking and webhook idempotency.
-- Additive only: existing creator payout records and states are preserved.
ALTER TABLE public.social_creator_payouts
  ADD COLUMN IF NOT EXISTS transfer_code text,
  ADD COLUMN IF NOT EXISTS transfer_id bigint,
  ADD COLUMN IF NOT EXISTS transfer_status text,
  ADD COLUMN IF NOT EXISTS transfer_initiated_at timestamptz,
  ADD COLUMN IF NOT EXISTS transfer_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS transfer_failure_reason text;

CREATE UNIQUE INDEX IF NOT EXISTS social_creator_payouts_transfer_code_uidx
  ON public.social_creator_payouts(transfer_code) WHERE transfer_code IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS social_creator_payouts_transfer_id_uidx
  ON public.social_creator_payouts(transfer_id) WHERE transfer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.social_creator_transfer_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL UNIQUE,
  event_type text NOT NULL CHECK (event_type IN ('transfer.success','transfer.failed','transfer.reversed')),
  payout_reference text NOT NULL,
  transfer_id bigint,
  transfer_code text,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS social_creator_transfer_events_reference_idx
  ON public.social_creator_transfer_events(payout_reference, received_at DESC);
