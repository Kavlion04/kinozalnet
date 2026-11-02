CREATE TABLE public.telegram_movie_requests (
  chat_id bigint NOT NULL,
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, movie_id)
);
GRANT ALL ON public.telegram_movie_requests TO service_role;
ALTER TABLE public.telegram_movie_requests ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_tg_movie_requests_movie ON public.telegram_movie_requests (movie_id);