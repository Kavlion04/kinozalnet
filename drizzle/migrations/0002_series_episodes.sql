CREATE TABLE public.episodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  season integer NOT NULL DEFAULT 1,
  episode_number integer NOT NULL,
  title text,
  video_url text,
  full_youtube_id text,
  subtitles_url text,
  duration_minutes integer,
  telegram_file_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT episodes_number_positive CHECK (episode_number >= 1 AND episode_number <= 5000),
  CONSTRAINT episodes_season_positive CHECK (season >= 1 AND season <= 100),
  CONSTRAINT episodes_unique_number UNIQUE (movie_id, season, episode_number)
);
GRANT SELECT ON public.episodes TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.episodes TO authenticated;
GRANT ALL ON public.episodes TO service_role;
ALTER TABLE public.episodes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view episodes" ON public.episodes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins insert episodes" ON public.episodes FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins update episodes" ON public.episodes FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins delete episodes" ON public.episodes FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE INDEX idx_episodes_movie ON public.episodes (movie_id, season, episode_number);

CREATE TABLE public.telegram_episode_requests (
  chat_id bigint NOT NULL,
  episode_id uuid NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, episode_id)
);
GRANT ALL ON public.telegram_episode_requests TO service_role;
ALTER TABLE public.telegram_episode_requests ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_tg_episode_requests_episode ON public.telegram_episode_requests (episode_id);