ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS telegram_file_id text;

CREATE TABLE public.telegram_admins (
  chat_id bigint PRIMARY KEY,
  user_id uuid NOT NULL,
  pending_file_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_admins TO service_role;
ALTER TABLE public.telegram_admins ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_link_tokens (
  token text PRIMARY KEY,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_link_tokens TO service_role;
ALTER TABLE public.telegram_link_tokens ENABLE ROW LEVEL SECURITY;