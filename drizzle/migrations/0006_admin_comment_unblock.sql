ALTER TABLE public.comment_strikes ADD COLUMN forgiven_at timestamptz;
CREATE OR REPLACE FUNCTION public.submit_moderated_comment(p_user_id uuid, p_movie_id uuid, p_nickname text, p_body text, p_matched_word text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer; blocked boolean;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 17));
  IF NOT EXISTS (SELECT 1 FROM public.movies WHERE id = p_movie_id) THEN RAISE EXCEPTION 'Movie not found'; END IF;
  IF length(trim(p_body)) NOT BETWEEN 1 AND 2000 OR length(trim(p_nickname)) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Invalid comment'; END IF;
  SELECT count(*) INTO n FROM public.comment_strikes WHERE user_id = p_user_id AND forgiven_at IS NULL;
  IF n >= 3 THEN RETURN jsonb_build_object('ok', false, 'blocked', true, 'strikes', n); END IF;
  IF p_matched_word IS NOT NULL THEN
    INSERT INTO public.comment_strikes(user_id, movie_id, body, matched_word) VALUES(p_user_id, p_movie_id, p_body, p_matched_word);
    n := n + 1; blocked := n >= 3;
    INSERT INTO public.notifications(user_id, title, body) VALUES(p_user_id,
      CASE WHEN blocked THEN 'Izoh yozish bloklandi' ELSE 'Haqoratli so‘z aniqlandi' END,
      CASE WHEN blocked THEN '3 marta haqorat ishlatdingiz. Endi izoh yoza olmaysiz.' ELSE format('Izoh yuborilmadi. Ogohlantirish %s/3. Uchinchi haqoratdan keyin izoh yozish yopiladi.', n) END);
    INSERT INTO public.notifications(user_id, title, body)
      SELECT DISTINCT user_id, 'Haqoratli izoh urinishi', format('%s: «%s» — %s/3%s', p_nickname, p_matched_word, n, CASE WHEN blocked THEN ' — bloklandi' ELSE '' END)
      FROM public.user_roles WHERE role = 'admin' AND user_id <> p_user_id;
    RETURN jsonb_build_object('ok', false, 'offense', true, 'strikes', n, 'blocked', blocked);
  END IF;
  INSERT INTO public.comments(user_id, movie_id, nickname, body) VALUES(p_user_id, p_movie_id, p_nickname, p_body);
  RETURN jsonb_build_object('ok', true);
END $$;
REVOKE ALL ON FUNCTION public.submit_moderated_comment(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_moderated_comment(uuid, uuid, text, text, text) TO service_role;
CREATE FUNCTION public.unblock_comment_user(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 17));
  UPDATE public.comment_strikes SET forgiven_at = now() WHERE user_id = p_user_id AND forgiven_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n > 0 THEN
    INSERT INTO public.notifications(user_id, title, body) VALUES(p_user_id, 'Izoh yozish qayta ochildi', 'Admin ogohlantirishlaringizni bekor qildi. Yana izoh yozishingiz mumkin. Haqoratli so‘z ishlatmang.');
  END IF;
  RETURN jsonb_build_object('ok', true, 'strikes', 0, 'blocked', false);
END $$;
REVOKE ALL ON FUNCTION public.unblock_comment_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unblock_comment_user(uuid) TO authenticated;
