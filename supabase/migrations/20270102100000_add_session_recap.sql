-- 終わったセッションの結果と振り返りを残す（Issue #35）。
--
-- 書けるのは主催者（行は game_sessions_update、列はここの権限で守る）、読めるのは主催者と参加が確定した人。
-- SELECT の権限は付けず、get_session_recap からだけ読む。

ALTER TABLE public.game_sessions
  ADD COLUMN recap_result text,
  ADD COLUMN recap_body text,
  ADD CONSTRAINT game_sessions_recap_result_check CHECK (char_length(recap_result) <= 30),
  ADD CONSTRAINT game_sessions_recap_body_check CHECK (char_length(recap_body) <= 2000),
  -- 完了にするときか、完了したあとにだけ書ける
  ADD CONSTRAINT game_sessions_recap_completed_check CHECK (
    session_phase = 'COMPLETED'
    OR (recap_result IS NULL AND recap_body IS NULL)
  );

GRANT UPDATE (recap_result, recap_body) ON public.game_sessions TO authenticated;

CREATE FUNCTION public.get_session_recap(p_session_id text)
RETURNS TABLE (recap_result text, recap_body text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT gs.recap_result, gs.recap_body
  FROM public.game_sessions gs
  WHERE gs.game_session_id = p_session_id
    AND (
      public.is_session_manager(p_session_id)
      OR EXISTS (
        SELECT 1
        FROM public.session_participants sp
        WHERE sp.session_id = gs.game_session_id
          AND sp.user_id = (SELECT public.current_app_user_id())
          AND sp.participant_status = 'CONFIRMED'
      )
    );
$$;

REVOKE ALL ON FUNCTION public.get_session_recap(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_session_recap(text) TO authenticated;
