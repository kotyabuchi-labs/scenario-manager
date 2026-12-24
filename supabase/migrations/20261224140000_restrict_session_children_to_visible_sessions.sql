-- 参加者とリンクの行を、親のセッションを読み出せる人だけに見せる（Issue #206）。
--
-- 誰がセッションを読み出せるかは game_sessions の SELECT ポリシーだけで決める。
-- 子の表は「親の行が見えるか」を EXISTS で確かめ、条件を書き写さない。
--
-- game_sessions のポリシーは参加者の表を引くので、そのままでは2つの表のポリシーが互いを呼び続ける。
-- 閲覧者の参加セッションを SECURITY DEFINER の関数で引き、循環を断つ。

-- 閲覧者が参加をやめていないセッション（申請中を含む）の ID。
-- 対象の利用者は引数で受け取らず、ログイン中の本人に決まる。
CREATE FUNCTION public.current_user_session_ids()
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT sp.session_id::text
  FROM public.session_participants sp
  WHERE sp.user_id = public.current_app_user_id()
    AND sp.participant_status <> 'WITHDRAWN'::public.participant_status;
$$;

REVOKE ALL ON FUNCTION public.current_user_session_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_session_ids() TO authenticated;

-- 条件は変えず、参加セッションの引き方だけを関数に替える（クエリごとに1回だけ評価される）
ALTER POLICY game_sessions_select_authenticated ON public.game_sessions
  USING (
    visibility = 'PUBLIC'::public.session_visibility
    OR created_by_id = (SELECT public.current_app_user_id())
    OR keeper_id = (SELECT public.current_app_user_id())
    OR game_session_id IN (SELECT public.current_user_session_ids())
  );

ALTER POLICY session_participants_select ON public.session_participants
  USING (
    EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
    )
  );

ALTER POLICY session_links_select ON public.session_links
  USING (
    EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_links.session_id
    )
  );

-- 申請できるのも、読み出せるセッションだけにする
ALTER POLICY session_participants_insert ON public.session_participants
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    AND participant_status = 'PENDING'::public.participant_status
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
    )
  );
