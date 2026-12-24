-- 参加申請と辞退の通知を、作成者でない GM にも届ける
-- （notifications.create.application-received-keeper・participant-withdrawn-keeper）。

-- セッションの作成者と GM に通知を作る内部関数。同じ人なら1件だけ作る。
CREATE FUNCTION public.notify_session_managers(
  p_session_id text,
  p_type public.notification_type
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_creator_id text;
  v_keeper_id text;
BEGIN
  SELECT created_by_id, keeper_id INTO v_creator_id, v_keeper_id
  FROM public.game_sessions
  WHERE game_session_id = p_session_id;
  PERFORM public.create_notification(v_creator_id, p_type, p_session_id);
  IF v_keeper_id IS DISTINCT FROM v_creator_id THEN
    PERFORM public.create_notification(v_keeper_id, p_type, p_session_id);
  END IF;
END;
$$;

-- トリガーの中からだけ使う。RPC から呼べないようにする
REVOKE EXECUTE ON FUNCTION public.notify_session_managers(
  text, public.notification_type
) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_participation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_schedule_phase public.schedule_phase;
BEGIN
  -- OLD は UPDATE のときだけ参照する（INSERT では値が無い）
  IF TG_OP = 'INSERT' THEN
    -- 申請: 作成者と GM に届く
    IF NEW.participant_status = 'PENDING' THEN
      PERFORM public.notify_session_managers(NEW.session_id, 'APPLICATION_RECEIVED');
    -- 追加: 申請を経ずに確定した参加者として加えられた人に届く（セッション作成の招待）。
    -- 作成者自身の行も同じ形で入るが、自分の操作なので create_notification が作らない
    ELSIF NEW.participant_status = 'CONFIRMED' THEN
      PERFORM public.create_notification(NEW.user_id, 'PARTICIPANT_ADDED', NEW.session_id);
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    -- 辞退した人の再申請: 作成者と GM に届く
    IF OLD.participant_status = 'WITHDRAWN' AND NEW.participant_status = 'PENDING' THEN
      PERFORM public.notify_session_managers(NEW.session_id, 'APPLICATION_RECEIVED');
    -- 確定した参加者の辞退: 作成者と GM に届く。承認前の申請の辞退では作らない
    ELSIF OLD.participant_status = 'CONFIRMED' AND NEW.participant_status = 'WITHDRAWN' THEN
      PERFORM public.notify_session_managers(NEW.session_id, 'PARTICIPANT_WITHDRAWN');
    -- 承認: 申請者に届く。日程が調整中なら、承認の通知の代わりにスケジュールの提出を頼む
    ELSIF OLD.participant_status = 'PENDING' AND NEW.participant_status = 'CONFIRMED' THEN
      SELECT schedule_phase INTO v_schedule_phase
      FROM public.game_sessions
      WHERE game_session_id = NEW.session_id;
      PERFORM public.create_notification(
        NEW.user_id,
        CASE WHEN v_schedule_phase = 'ADJUSTING'
          THEN 'SCHEDULE_REQUESTED_ON_APPROVAL'::public.notification_type
          ELSE 'APPLICATION_APPROVED'::public.notification_type
        END,
        NEW.session_id
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
