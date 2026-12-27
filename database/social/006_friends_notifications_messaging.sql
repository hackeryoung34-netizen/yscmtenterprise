-- YSCMT Social: friends, notifications and direct messaging.
-- Additive migration; existing profiles, posts and media are preserved.
CREATE TABLE IF NOT EXISTS public.social_friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES social_auth."user"(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES social_auth."user"(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT social_friend_requests_not_self CHECK (requester_id <> recipient_id),
  CONSTRAINT social_friend_requests_pair_unique UNIQUE (requester_id, recipient_id)
);
CREATE INDEX IF NOT EXISTS social_friend_requests_inbox_idx ON public.social_friend_requests(recipient_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS social_friend_requests_outbox_idx ON public.social_friend_requests(requester_id,status,created_at DESC);
CREATE TABLE IF NOT EXISTS public.social_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES social_auth."user"(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES social_auth."user"(id) ON DELETE SET NULL,
  notification_type text NOT NULL,
  entity_id uuid,
  message text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS social_notifications_inbox_idx ON public.social_notifications(recipient_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.social_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_type text NOT NULL DEFAULT 'direct' CHECK (conversation_type IN ('direct','group')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.social_conversation_members (
  conversation_id uuid NOT NULL REFERENCES public.social_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES social_auth."user"(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id,user_id)
);
CREATE INDEX IF NOT EXISTS social_conversation_members_user_idx ON public.social_conversation_members(user_id,joined_at DESC);
CREATE TABLE IF NOT EXISTS public.social_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.social_conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES social_auth."user"(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX IF NOT EXISTS social_messages_conversation_idx ON public.social_messages(conversation_id,created_at DESC);
