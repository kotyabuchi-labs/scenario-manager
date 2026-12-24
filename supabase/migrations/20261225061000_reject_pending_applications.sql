-- 承認待ちの申請を、理由を添えてまとめて断る（Issue #141）。

-- 申請の行は拒否で消えるので、理由は通知の側に持つ（sessions.decision.participation-bulk-reject-notice）
ALTER TABLE public.notifications
  ADD COLUMN rejection_reason text,
  ADD CONSTRAINT notifications_rejection_reason_check CHECK (
    rejection_reason IS NULL
    OR (type = 'APPLICATION_REJECTED' AND char_length(rejection_reason) BETWEEN 1 AND 200)
  ),
  DROP CONSTRAINT notifications_target_by_type,
  ADD CONSTRAINT notifications_target_by_type CHECK (
    CASE
      WHEN type IN (
        'APPLICATION_RECEIVED',
        'APPLICATION_APPROVED',
        'APPLICATION_REJECTED',
        'PARTICIPANT_ADDED',
        'PARTICIPANT_WITHDRAWN',
        'KEEPER_REPLACED',
        'SCHEDULE_REQUESTED_ON_APPROVAL',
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

-- 申請を断られた人も、フォロワーのみのセッションの行を読めないことがある
CREATE OR REPLACE FUNCTION public.left_session_name(public.notifications)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN $1.type IN ('KEEPER_REPLACED', 'APPLICATION_REJECTED') THEN (
    SELECT s.session_name
    FROM public.notifications n
    JOIN public.game_sessions s ON s.game_session_id = n.session_id
    WHERE n.notification_id = $1.notification_id
      AND n.type IN ('KEEPER_REPLACED', 'APPLICATION_REJECTED')
      AND n.recipient_id = public.current_app_user_id()
  ) END;
$$;

-- 承認待ちの申請をすべて消し、断られた人それぞれに通知を作る。断った件数を返す。
-- 1回の呼び出しが1つのトランザクションなので、途中で失敗すると申請も通知も元のままになる。
-- GM・作成者でなければ 42501、準備中・進行中でなければ PT409 で拒否する。
CREATE FUNCTION public.reject_pending_applications(p_session_id text, p_reason text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id text := public.current_app_user_id();
  v_phase public.session_phase;
  v_rejected integer;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to reject applications for this session'
      USING ERRCODE = '42501';
  END IF;

  -- 承認は申請の行を押さえてからセッションの行を書き換える（replace_session_keeper）。
  -- 同じ順に押さえ、同時の承認と互いに待ち合わないようにする
  PERFORM 1
  FROM public.session_participants
  WHERE session_id = p_session_id AND participant_status = 'PENDING'
  ORDER BY user_id
  FOR UPDATE;

  -- 確かめてから終わるまでの間に、セッションの状態と主催者が変わらないようにする
  SELECT session_phase INTO v_phase
  FROM public.game_sessions
  WHERE game_session_id = p_session_id
  FOR SHARE;

  -- 待っている間に GM が交代していることがあるので、行を押さえてからもう一度確かめる
  IF NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to reject applications for this session'
      USING ERRCODE = '42501';
  END IF;

  IF v_phase NOT IN ('PREPARATION', 'IN_PROGRESS') THEN
    RAISE EXCEPTION 'Session phase does not accept bulk rejection'
      USING ERRCODE = 'PT409';
  END IF;

  WITH rejected AS (
    DELETE FROM public.session_participants
    WHERE session_id = p_session_id AND participant_status = 'PENDING'
    RETURNING user_id
  ), notified AS (
    -- 自分の操作では自分に知らせない（create_notification と同じ）
    INSERT INTO public.notifications (recipient_id, actor_id, type, session_id, rejection_reason)
    SELECT user_id, v_actor_id, 'APPLICATION_REJECTED', p_session_id, nullif(p_reason, '')
    FROM rejected
    WHERE user_id <> v_actor_id
  )
  SELECT count(*) INTO v_rejected FROM rejected;

  RETURN v_rejected;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reject_pending_applications(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_pending_applications(text, text) TO authenticated;
