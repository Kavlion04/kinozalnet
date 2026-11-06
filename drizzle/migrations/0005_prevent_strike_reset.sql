DROP POLICY IF EXISTS "Admins delete strikes" ON public.comment_strikes;
REVOKE DELETE ON public.comment_strikes FROM authenticated;
COMMENT ON TABLE public.comment_strikes IS 'Immutable violation history for permanent three-strike comment blocking; writes are service-only.';