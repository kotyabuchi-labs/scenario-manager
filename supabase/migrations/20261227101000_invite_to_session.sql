-- 主催者が、URL を知っている人だけの募集へ利用者を招待する（Issue #386）。
-- 招待は通知を届けるだけで、参加は申請と承認で決める。

ALTER TABLE public.notifications
  DROP CONSTRAINT notifications_target_by_type,
  ADD CONSTRAINT notifications_target_by_type CHECK (
    CASE
      WHEN type IN (
        'SESSION_INVITED',
        'APPLICATION_RECEIVED',
        'APPLICATION_APPROVED',
        'APPLICATION_REJECTED',
        'PARTICIPANT_ADDED',
        'PARTICIPANT_WITHDRAWN',
        'PARTICIPANT_REMOVED',
        'KEEPER_REPLACED',
        'SCHEDULE_REQUESTED_ON_APPROVAL',
        'SCHEDULE_REQUESTED_ON_RESCHEDULE',
        'DATE_CONFIRMED',
        'SESSION_CANCELLED',
        'CHARACTER_SHEET_REQUESTED'
      ) THEN session_id IS NOT NULL
        AND feedback_id IS NULL
        AND comment_id IS NULL
        AND feedback_status IS NULL
      WHEN type = 'FEEDBACK_STATUS_CHANGED' THEN session_id IS NULL
        AND feedback_id IS NOT NULL
        AND comment_id IS NULL
        AND feedback_status IS NOT NULL
      -- コメントの通知は、移る先のフィードバックも直接指す
      WHEN type = 'FEEDBACK_COMMENT' THEN session_id IS NULL
        AND feedback_id IS NOT NULL
        AND comment_id IS NOT NULL
        AND feedback_status IS NULL
      ELSE false
    END
  );

-- 招待の通知が残っている間は、同じ人をもう一度招待しても増やさない
CREATE UNIQUE INDEX notifications_session_invited_idx
  ON public.notifications (session_id, recipient_id)
  WHERE type = 'SESSION_INVITED';

-- 選んだ利用者のうち、まだ招待していない人に通知を届け、届けた人数を返す
CREATE FUNCTION public.invite_to_session(p_session_id text, p_user_ids text[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id text := public.current_app_user_id();
  v_session record;
  v_invited integer;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to invite users to this session'
      USING ERRCODE = '42501';
  END IF;

  IF cardinality(p_user_ids) > 50 THEN
    RAISE EXCEPTION 'Too many users to invite at once'
      USING ERRCODE = '22023';
  END IF;

  -- 確かめてから終わるまでの間に、セッションの状態・公開範囲・主催者が変わらないようにする
  SELECT session_phase, visibility INTO v_session
  FROM public.game_sessions
  WHERE game_session_id = p_session_id
  FOR SHARE;

  -- 待っている間に GM が交代していることがあるので、行を押さえてからもう一度確かめる
  IF NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to invite users to this session'
      USING ERRCODE = '42501';
  END IF;

  IF v_session.session_phase <> 'RECRUITING' OR v_session.visibility <> 'LINK_ONLY' THEN
    RAISE EXCEPTION 'Session does not accept invitations'
      USING ERRCODE = 'PT409';
  END IF;

  -- 主催者と、申請中か確定の参加者には届けない
  INSERT INTO public.notifications (recipient_id, actor_id, type, session_id)
  SELECT u.user_id, v_actor_id, 'SESSION_INVITED', p_session_id
  FROM public.users u
  JOIN public.game_sessions gs ON gs.game_session_id = p_session_id
  WHERE u.user_id = ANY (p_user_ids)
    AND u.user_id <> gs.created_by_id
    AND u.user_id IS DISTINCT FROM gs.keeper_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.session_participants sp
      WHERE sp.session_id = p_session_id
        AND sp.user_id = u.user_id
        AND sp.participant_status IN ('PENDING', 'CONFIRMED')
    )
  ORDER BY u.user_id
  ON CONFLICT (session_id, recipient_id) WHERE type = 'SESSION_INVITED' DO NOTHING;
  GET DIAGNOSTICS v_invited = ROW_COUNT;

  RETURN v_invited;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.invite_to_session(text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_to_session(text, text[]) TO authenticated;

-- 通知は受け取った本人しか読めないので、招待済みの利用者を主催者にだけ返す
CREATE FUNCTION public.get_session_invited_user_ids(p_session_id text)
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT n.recipient_id::text
  FROM public.notifications n
  WHERE n.session_id = p_session_id
    AND n.type = 'SESSION_INVITED'
    AND public.is_session_manager(p_session_id);
$$;

REVOKE EXECUTE ON FUNCTION public.get_session_invited_user_ids(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_session_invited_user_ids(text) TO authenticated;

-- 招待された人も、URL を知っている人だけのセッションの行を一覧の読み出しでは読めない
CREATE OR REPLACE FUNCTION public.left_session_name(public.notifications)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN $1.type IN ('SESSION_INVITED', 'KEEPER_REPLACED', 'APPLICATION_REJECTED', 'PARTICIPANT_REMOVED') THEN (
    SELECT s.session_name
    FROM public.notifications n
    JOIN public.game_sessions s ON s.game_session_id = n.session_id
    WHERE n.notification_id = $1.notification_id
      AND n.type IN ('SESSION_INVITED', 'KEEPER_REPLACED', 'APPLICATION_REJECTED', 'PARTICIPANT_REMOVED')
      AND n.recipient_id = public.current_app_user_id()
  ) END;
$$;

CREATE OR REPLACE FUNCTION public.left_session_link_id(public.notifications)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN $1.type IN ('SESSION_INVITED', 'KEEPER_REPLACED', 'APPLICATION_REJECTED', 'PARTICIPANT_REMOVED') THEN (
    SELECT s.game_session_id::text
    FROM public.notifications n
    JOIN public.game_sessions s ON s.game_session_id = n.session_id
    WHERE n.notification_id = $1.notification_id
      AND n.type IN ('SESSION_INVITED', 'KEEPER_REPLACED', 'APPLICATION_REJECTED', 'PARTICIPANT_REMOVED')
      AND n.recipient_id = public.current_app_user_id()
      AND s.visibility = 'LINK_ONLY'::public.session_visibility
      AND s.session_phase <> 'COMPLETED'::public.session_phase
  ) END;
$$;
