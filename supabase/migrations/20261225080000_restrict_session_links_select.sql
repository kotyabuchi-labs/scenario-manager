-- ============================================================================
-- セッションの会場・ツールのリンクを、主催者と参加が確定した人だけが読めるようにする
-- ============================================================================
-- 0028 の session_links_select は USING (true) で、Discord の招待などが
-- 未ログインでも REST API から読めた。画面で隠すだけでは防げないため、DB で絞る。
-- 参加の確定は管理者しかできず、参加の行は別のセッションへ付け替えられない（guard_session_participant_update と
-- session_participants_insert の PENDING 固定）ので、この条件は自分では満たせない。
-- anon には対象のポリシーを作らない（current_app_user_id() は anon に EXECUTE が無い）。
-- ============================================================================

DROP POLICY IF EXISTS session_links_select ON public.session_links;

CREATE POLICY session_links_select ON public.session_links
  FOR SELECT TO authenticated
  USING (
    public.is_session_manager(session_id)
    OR EXISTS (
      SELECT 1
      FROM public.session_participants sp
      WHERE sp.session_id = session_links.session_id
        AND sp.user_id = (SELECT public.current_app_user_id())
        AND sp.participant_status = 'CONFIRMED'::public.participant_status
    )
  );
