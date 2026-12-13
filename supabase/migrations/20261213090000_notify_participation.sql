-- 参加の出来事の通知（docs/plans/notifications.md の Batch 10・11）
-- 通知はトリガーの中で、操作した人（current_app_user_id()）の名前で作る（create-in-db）。

-- 通知を1件作る内部関数。トリガーと RPC からだけ呼ぶ。
-- 操作した人が分からない書き込み（service_role・ダッシュボード・seed）では作らない（no-trigger-operation-yet）。
-- 受け手が操作した人と同じなら作らない（no-self-notice）。
CREATE FUNCTION public.create_notification(
  p_recipient_id text,
  p_type public.notification_type,
  p_session_id text DEFAULT NULL,
  p_feedback_id text DEFAULT NULL,
  p_comment_id text DEFAULT NULL,
  p_feedback_status public.feedback_status DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id text := public.current_app_user_id();
BEGIN
  IF v_actor_id IS NULL OR p_recipient_id IS NULL OR p_recipient_id = v_actor_id THEN
    RETURN;
  END IF;
  INSERT INTO public.notifications (
    recipient_id, actor_id, type, session_id, feedback_id, comment_id, feedback_status
  ) VALUES (
    p_recipient_id, v_actor_id, p_type, p_session_id, p_feedback_id, p_comment_id, p_feedback_status
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_notification(
  text, public.notification_type, text, text, text, public.feedback_status
) FROM PUBLIC, anon, authenticated;

-- 参加者の行の変化から、参加の出来事の通知を作る
CREATE FUNCTION public.notify_participation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_creator_id text;
  v_schedule_phase public.schedule_phase;
BEGIN
  -- OLD は UPDATE のときだけ参照する（INSERT では値が無い）
  IF TG_OP = 'INSERT' THEN
    -- 申請: 作成者に届く
    IF NEW.participant_status = 'PENDING' THEN
      SELECT created_by_id INTO v_creator_id
      FROM public.game_sessions
      WHERE game_session_id = NEW.session_id;
      PERFORM public.create_notification(v_creator_id, 'APPLICATION_RECEIVED', NEW.session_id);
    -- 追加: 申請を経ずに確定した参加者として加えられた人に届く（セッション作成の招待）。
    -- 作成者自身の行も同じ形で入るが、自分の操作なので create_notification が作らない
    ELSIF NEW.participant_status = 'CONFIRMED' THEN
      PERFORM public.create_notification(NEW.user_id, 'PARTICIPANT_ADDED', NEW.session_id);
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    -- 辞退した人の再申請: 作成者に届く
    IF OLD.participant_status = 'WITHDRAWN' AND NEW.participant_status = 'PENDING' THEN
      SELECT created_by_id INTO v_creator_id
      FROM public.game_sessions
      WHERE game_session_id = NEW.session_id;
      PERFORM public.create_notification(v_creator_id, 'APPLICATION_RECEIVED', NEW.session_id);
    -- 確定した参加者の辞退: 作成者に届く。承認前の申請の辞退では作らない
    ELSIF OLD.participant_status = 'CONFIRMED' AND NEW.participant_status = 'WITHDRAWN' THEN
      SELECT created_by_id INTO v_creator_id
      FROM public.game_sessions
      WHERE game_session_id = NEW.session_id;
      PERFORM public.create_notification(v_creator_id, 'PARTICIPANT_WITHDRAWN', NEW.session_id);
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

-- トリガーからだけ使う。RPC から呼べないようにする
REVOKE EXECUTE ON FUNCTION public.notify_participation() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_notify_participation
  AFTER INSERT OR UPDATE OF participant_status ON public.session_participants
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_participation();
