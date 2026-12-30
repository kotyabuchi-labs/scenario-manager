-- セッションのシナリオを決めた・変えたら、確定した参加者と申請中の人に知らせる（Issue #147）。
-- シナリオの変更は今のアプリからもできる。通知の種類を知らない古いアプリはこの通知を表示できないので、
-- このマイグレーションは、新しいアプリを出したあとに適用する。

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

CREATE OR REPLACE FUNCTION public.notify_session_state()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_recipient_id text;
BEGIN
  -- 日程の確定と組み直し: 確定した日時が記録し直されるたびに、確定した参加者に届く
  IF NEW.schedule_confirmed_at IS NOT NULL
    AND NEW.schedule_confirmed_at IS DISTINCT FROM OLD.schedule_confirmed_at THEN
    FOR v_recipient_id IN
      SELECT user_id
      FROM public.session_participants
      WHERE session_id = NEW.game_session_id
        AND participant_status = 'CONFIRMED'
    LOOP
      PERFORM public.create_notification(v_recipient_id, 'DATE_CONFIRMED', NEW.game_session_id);
    END LOOP;
  END IF;

  -- シナリオの決定と変更: シナリオが入る・別のシナリオに変わるたびに、確定した参加者と申請中の人に届く。
  -- 解除して未定に戻したときは知らせない
  IF NEW.scenario_id IS NOT NULL
    AND NEW.scenario_id IS DISTINCT FROM OLD.scenario_id THEN
    FOR v_recipient_id IN
      SELECT user_id
      FROM public.session_participants
      WHERE session_id = NEW.game_session_id
        AND participant_status IN ('CONFIRMED', 'PENDING')
    LOOP
      PERFORM public.create_notification(v_recipient_id, 'SCENARIO_DECIDED', NEW.game_session_id);
    END LOOP;
  END IF;

  -- 中止: 中止になったとき1回だけ、確定した参加者と申請中の人に届く。
  -- 中止の Action と状態の変更の Action のどちらから中止にしても同じになる
  IF NEW.session_phase = 'CANCELLED'
    AND OLD.session_phase IS DISTINCT FROM 'CANCELLED' THEN
    FOR v_recipient_id IN
      SELECT user_id
      FROM public.session_participants
      WHERE session_id = NEW.game_session_id
        AND participant_status IN ('CONFIRMED', 'PENDING')
    LOOP
      PERFORM public.create_notification(v_recipient_id, 'SESSION_CANCELLED', NEW.game_session_id);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

-- シナリオの列の更新でも動かす
CREATE OR REPLACE TRIGGER trg_notify_session_state
AFTER UPDATE OF schedule_confirmed_at, session_phase, scenario_id ON public.game_sessions
FOR EACH ROW
EXECUTE FUNCTION public.notify_session_state();
