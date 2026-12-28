-- URLを知っている人だけのセッションは、ID を知っている人にだけ1件ずつ見せる（Issue #386）。

-- 要求のヘッダーで指定されたセッションの ID。画面は、URL の ID で開くときにだけ渡す。
CREATE FUNCTION public.requested_session_id()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT nullif(current_setting('request.headers', true), '')::json ->> 'x-session-id';
$$;

REVOKE ALL ON FUNCTION public.requested_session_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.requested_session_id() TO anon, authenticated;

-- 参加者・申請の規則は親のセッションが読めるかを見ているので、この2か所で足りる。
-- ID の指定が無い要求では、条件を変えて一覧しても1件も返らない。
-- 完了したセッションは除く。シナリオのレビュー（user_reviews.session_id）は誰でも読めるので、
-- ID が知られていないとは言えなくなる。レビューを結び付けられるのは、完了したセッションだけ。
ALTER POLICY game_sessions_select_anon ON public.game_sessions
  USING (
    visibility = 'PUBLIC'::public.session_visibility
    OR (
      visibility = 'LINK_ONLY'::public.session_visibility
      AND session_phase <> 'COMPLETED'::public.session_phase
      AND game_session_id = (SELECT public.requested_session_id())
    )
  );

ALTER POLICY game_sessions_select_authenticated ON public.game_sessions
  USING (
    visibility = 'PUBLIC'::public.session_visibility
    OR created_by_id = (SELECT public.current_app_user_id())
    OR keeper_id = (SELECT public.current_app_user_id())
    OR game_session_id IN (SELECT public.current_user_session_ids())
    OR (
      visibility = 'FOLLOWERS_ONLY'::public.session_visibility
      AND organizer_id IN (
        SELECT uf.followee_id
        FROM public.user_follows uf
        WHERE uf.follower_id = (SELECT public.current_app_user_id())
      )
    )
    OR (
      visibility = 'LINK_ONLY'::public.session_visibility
      AND session_phase <> 'COMPLETED'::public.session_phase
      AND game_session_id = (SELECT public.requested_session_id())
    )
  );
