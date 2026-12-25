-- レビューの投稿と、一緒に選んだプレイ済みを1つの処理で保存する（Issue #17）。

-- 公開コメントとネタバレを含む感想は、それぞれ2000文字まで。
ALTER TABLE public.user_reviews
  ADD CONSTRAINT user_reviews_open_comment_length_check
    CHECK (char_length(open_comment) <= 2000),
  ADD CONSTRAINT user_reviews_spoiler_comment_length_check
    CHECK (char_length(spoiler_comment) <= 2000);

-- 書き込めるのは本人の行だけなので、権限は表のポリシーに任せる。
CREATE FUNCTION public.create_review(
  p_user_review_id text,
  p_scenario_id text,
  p_mark_played boolean,
  p_session_id text DEFAULT NULL,
  p_rating integer DEFAULT NULL,
  p_open_comment text DEFAULT NULL,
  p_spoiler_comment text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id text := public.current_app_user_id();
BEGIN
  INSERT INTO public.user_reviews (
    user_review_id, user_id, scenario_id, session_id,
    rating, open_comment, spoiler_comment
  ) VALUES (
    p_user_review_id, v_user_id, p_scenario_id, p_session_id,
    p_rating, p_open_comment, p_spoiler_comment
  );

  IF p_mark_played THEN
    INSERT INTO public.user_scenario_preferences (
      scenario_id, user_id,
      is_played, is_like, is_watched, can_keeper, had_scenario
    ) VALUES (p_scenario_id, v_user_id, true, false, false, false, false)
    -- お気に入りなどの、ほかの記録は変えない
    ON CONFLICT (scenario_id, user_id) DO UPDATE SET is_played = true;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.create_review(
  text, text, boolean, text, integer, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_review(
  text, text, boolean, text, integer, text, text
) TO authenticated;
