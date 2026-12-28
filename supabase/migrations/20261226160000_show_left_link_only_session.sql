-- URLを知っている人だけのセッションから外れた人の通知を、詳細に移れるようにする（Issue #386）。
-- 受け取った人はセッションの行を一覧の読み出しでは読めないので、開いてよい ID だけを返す。
CREATE FUNCTION public.left_session_link_id(public.notifications)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN $1.type IN ('KEEPER_REPLACED', 'APPLICATION_REJECTED', 'PARTICIPANT_REMOVED') THEN (
    SELECT s.game_session_id::text
    FROM public.notifications n
    JOIN public.game_sessions s ON s.game_session_id = n.session_id
    WHERE n.notification_id = $1.notification_id
      AND n.type IN ('KEEPER_REPLACED', 'APPLICATION_REJECTED', 'PARTICIPANT_REMOVED')
      AND n.recipient_id = public.current_app_user_id()
      AND s.visibility = 'LINK_ONLY'::public.session_visibility
      AND s.session_phase <> 'COMPLETED'::public.session_phase
  ) END;
$$;

REVOKE ALL ON FUNCTION public.left_session_link_id(public.notifications) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.left_session_link_id(public.notifications) TO authenticated;
