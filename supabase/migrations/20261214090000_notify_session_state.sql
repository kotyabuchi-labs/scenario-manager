-- セッションの状態が変わったとき（日程の確定・組み直し、中止）に、参加者へ通知を作る。
-- 通知を作る判断は public.create_notification に任せ、操作した本人には作らない。

CREATE FUNCTION public.notify_session_state()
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

-- トリガーからだけ使う。RPC から呼べないようにする
REVOKE EXECUTE ON FUNCTION public.notify_session_state() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_notify_session_state
  AFTER UPDATE OF schedule_confirmed_at, session_phase ON public.game_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_session_state();
