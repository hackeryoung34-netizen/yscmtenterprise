
-- YSCMT creator payout recipients.
-- Only Paystack's recipient code and masked account metadata are stored here;
-- the raw bank account number is not stored in the YSCMT database.
CREATE TABLE IF NOT EXISTS public.social_creator_payout_recipients (
  creator_id uuid PRIMARY KEY REFERENCES social_auth."user"(id) ON DELETE CASCADE,
  recipient_code text NOT NULL UNIQUE,
  account_name text NOT NULL,
  bank_name text NOT NULL,
  bank_code text NOT NULL,
  account_last4 char(4) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
