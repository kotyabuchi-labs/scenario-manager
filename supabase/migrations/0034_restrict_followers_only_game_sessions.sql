-- ============================================================================
-- 0034: フォロワー限定のセッションを、作成者・GM・参加者だけが読めるようにする
-- ============================================================================
-- 背景:
--   0028 の game_sessions_select は USING (true) で、visibility = 'FOLLOWERS_ONLY' の
--   セッションも anon キーで誰でも読めた。アプリ側で絞っても、REST API を直接呼べば読める。
--
-- 方針:
--   - フォローのテーブルと処理はまだ無いため、FOLLOWERS_ONLY を読めるのは
--     作成者・GM・参加をやめていない参加者（申請中を含む）だけにする
--   - current_app_user_id() は anon に EXECUTE が無いため、anon と authenticated で
--     ポリシーを分ける（同じポリシーの OR に入れると anon で権限エラーになりうる）
--   - 参加者の確認は session_participants を直接引く。session_participants_select は
--     USING (true) で game_sessions を参照しないため、RLS は循環しない。
--     PostgreSQL はこの EXISTS をクエリごとに 1 回だけ評価する（閲覧者の参加セッションを
--     まとめて引く）ため、user_id のインデックスを足して全件走査を避ける
--   - game_sessions を読む RPC・トリガーはすべて SECURITY DEFINER のため影響しない
-- ============================================================================

-- 閲覧者の参加セッションを user_id で引く（getSessionScope の取得にも効く）
CREATE INDEX IF NOT EXISTS session_participants_user_id_idx
  ON public.session_participants (user_id);

DROP POLICY IF EXISTS game_sessions_select ON public.game_sessions;

-- 未ログインは全体公開だけ
CREATE POLICY game_sessions_select_anon ON public.game_sessions
  FOR SELECT TO anon
  USING (visibility = 'PUBLIC'::public.session_visibility);

-- ログイン中は全体公開に加えて、自分が作成者・GM・参加者のセッション
CREATE POLICY game_sessions_select_authenticated ON public.game_sessions
  FOR SELECT TO authenticated
  USING (
    visibility = 'PUBLIC'::public.session_visibility
    OR created_by_id = (SELECT public.current_app_user_id())
    OR keeper_id = (SELECT public.current_app_user_id())
    OR EXISTS (
      SELECT 1
      FROM public.session_participants sp
      WHERE sp.session_id = game_sessions.game_session_id
        AND sp.user_id = (SELECT public.current_app_user_id())
        AND sp.participant_status <> 'WITHDRAWN'::public.participant_status
    )
  );
