-- GM の枠の申請を承認したら、申請者をセッションの GM にする（Issue #139）。
-- 前の GM がいれば置き換え、その人の参加を辞退済みにして、交代したことを知らせる。

ALTER TABLE public.notifications
  DROP CONSTRAINT notifications_target_by_type,
  ADD CONSTRAINT notifications_target_by_type CHECK (
    CASE
      WHEN type IN (
        'APPLICATION_RECEIVED',
        'APPLICATION_APPROVED',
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

CREATE FUNCTION public.replace_session_keeper()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_previous_keeper_id text;
BEGIN
  -- 同時の承認で2人とも GM にならないよう、行を押さえてから前の GM を読む。
  -- 先に作られる通知が外部キーの確認で同じ行を押さえているので、それと両立する強さにする
  SELECT keeper_id INTO v_previous_keeper_id
  FROM public.game_sessions
  WHERE game_session_id = NEW.session_id
  FOR NO KEY UPDATE;

  -- 先に GM を書き換え、前の GM を辞退済みにしたときに GM が空にならないようにする
  UPDATE public.game_sessions
  SET keeper_id = NEW.user_id
  WHERE game_session_id = NEW.session_id;

  IF v_previous_keeper_id IS NULL OR v_previous_keeper_id = NEW.user_id THEN
    RETURN NULL;
  END IF;

  -- 外れるのは GM だった人だけ。ほかの GM の枠の参加者は残す（sessions.decision.new-invited-keeper）。
  -- ここからの更新では、notify_participation は「辞退しました」の通知を作らない
  UPDATE public.session_participants
  SET participant_status = 'WITHDRAWN'
  WHERE session_id = NEW.session_id
    AND user_id = v_previous_keeper_id
    AND participant_status = 'CONFIRMED';

  PERFORM public.create_notification(v_previous_keeper_id, 'KEEPER_REPLACED', NEW.session_id);
  RETURN NULL;
END;
$$;

-- トリガーからだけ使う。RPC から呼べないようにする
REVOKE EXECUTE ON FUNCTION public.replace_session_keeper() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_replace_session_keeper
  AFTER UPDATE OF participant_status ON public.session_participants
  FOR EACH ROW
  WHEN (
    NEW.participant_type = 'KEEPER'
    AND OLD.participant_status = 'PENDING'
    AND NEW.participant_status = 'CONFIRMED'
  )
  EXECUTE FUNCTION public.replace_session_keeper();

-- 辞退の通知を、本人の操作による辞退だけに限る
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
    -- 確定した参加者の辞退: 作成者と GM に届く。承認前の申請の辞退では作らない。
    -- GM の交代で外れたとき（ほかのトリガーの中からの更新）は、本人の辞退ではないので作らない
    ELSIF OLD.participant_status = 'CONFIRMED' AND NEW.participant_status = 'WITHDRAWN'
      AND pg_catalog.pg_trigger_depth() = 1 THEN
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

-- 参加の枠は、辞退してから申請し直すときだけ本人が選び直せる
CREATE OR REPLACE FUNCTION public.guard_session_participant_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF NEW.session_id IS DISTINCT FROM OLD.session_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'session_id と user_id は変更できません'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.character_sheet_url IS DISTINCT FROM OLD.character_sheet_url
    AND (
      OLD.user_id IS DISTINCT FROM public.current_app_user_id()
      OR OLD.participant_status <> 'CONFIRMED'::public.participant_status
    ) THEN
    RAISE EXCEPTION 'キャラクターシートの URL は確定した参加者本人のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  IF public.is_session_manager(OLD.session_id) THEN
    RETURN NEW;
  END IF;

  IF NEW.participant_status = 'CONFIRMED'::public.participant_status
    AND OLD.participant_status <> 'CONFIRMED'::public.participant_status THEN
    RAISE EXCEPTION '参加の確定はセッションの管理者のみ行えます'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
    RAISE EXCEPTION '承認日時はセッションの管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.participant_status <> 'WITHDRAWN'::public.participant_status
    AND NEW.participant_type IS DISTINCT FROM OLD.participant_type THEN
    RAISE EXCEPTION '申請後の参加種別はセッションの管理者のみ変更できます'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;
