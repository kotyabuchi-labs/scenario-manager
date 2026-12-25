-- GM が交代した通知に出す、外れたセッションの今の名前（notifications.display.keeper-replaced）。
-- フォロワーのみのセッションから外れた人はセッションの行を読めないので、その通知の受け手にだけ名前を返す。
-- ほかの種類の行では読み直さない。渡された行の値は信用せず、通知の ID から読み直す。
CREATE FUNCTION public.left_session_name(public.notifications)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN $1.type = 'KEEPER_REPLACED' THEN (
    SELECT s.session_name
    FROM public.notifications n
    JOIN public.game_sessions s ON s.game_session_id = n.session_id
    WHERE n.notification_id = $1.notification_id
      AND n.type = 'KEEPER_REPLACED'
      AND n.recipient_id = public.current_app_user_id()
  ) END;
$$;

REVOKE EXECUTE ON FUNCTION public.left_session_name(public.notifications) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.left_session_name(public.notifications) TO authenticated;
