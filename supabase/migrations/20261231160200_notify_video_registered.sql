-- プレイ動画が登録されたら、同じセッションの関係者に知らせる（Issue #20）。
-- 通知の種類を知らない古いアプリはこの通知を表示できないが、古いアプリには登録の操作が無く通知は作られないので、アプリを出す前に適用してよい。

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
        'SCENARIO_DECIDED',
        'SESSION_CANCELLED',
        'CHARACTER_SHEET_REQUESTED',
        'VIDEO_REGISTERED'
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

CREATE FUNCTION public.notify_video_registered()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_recipient_id text;
BEGIN
  -- 主催者・GM と確定した参加者を重ねずに選ぶ。登録した本人には create_notification が作らない
  FOR v_recipient_id IN
    SELECT unnest(manager_ids)
    FROM public.game_sessions
    WHERE game_session_id = NEW.session_id
    UNION
    SELECT user_id
    FROM public.session_participants
    WHERE session_id = NEW.session_id
      AND participant_status = 'CONFIRMED'
  LOOP
    PERFORM public.create_notification(v_recipient_id, 'VIDEO_REGISTERED', NEW.session_id);
  END LOOP;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_video_registered() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_notify_video_registered
AFTER INSERT ON public.video_links
FOR EACH ROW
EXECUTE FUNCTION public.notify_video_registered();
