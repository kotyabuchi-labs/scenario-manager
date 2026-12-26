-- 主催者が、作ったあとのセッションの参加者を入れ替える（Issue #385）。

-- 断った理由の列を、主催者から本人へのメッセージとして、外した人への通知と共用する
ALTER TABLE public.notifications RENAME COLUMN rejection_reason TO organizer_message;

ALTER TABLE public.notifications
  DROP CONSTRAINT notifications_rejection_reason_check,
  ADD CONSTRAINT notifications_organizer_message_check CHECK (
    organizer_message IS NULL
    OR (
      type IN ('APPLICATION_REJECTED', 'PARTICIPANT_REMOVED')
      AND char_length(organizer_message) BETWEEN 1 AND 200
    )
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
        'PARTICIPANT_REMOVED',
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

CREATE OR REPLACE FUNCTION public.reject_pending_applications(p_session_id text, p_reason text)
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
    INSERT INTO public.notifications (recipient_id, actor_id, type, session_id, organizer_message)
    SELECT user_id, v_actor_id, 'APPLICATION_REJECTED', p_session_id, nullif(p_reason, '')
    FROM rejected
    WHERE user_id <> v_actor_id
  )
  SELECT count(*) INTO v_rejected FROM rejected;

  RETURN v_rejected;
END;
$$;

-- 外された人も、フォロワーのみのセッションの行を読めないことがある
CREATE OR REPLACE FUNCTION public.left_session_name(public.notifications)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN $1.type IN ('KEEPER_REPLACED', 'APPLICATION_REJECTED', 'PARTICIPANT_REMOVED') THEN (
    SELECT s.session_name
    FROM public.notifications n
    JOIN public.game_sessions s ON s.game_session_id = n.session_id
    WHERE n.notification_id = $1.notification_id
      AND n.type IN ('KEEPER_REPLACED', 'APPLICATION_REJECTED', 'PARTICIPANT_REMOVED')
      AND n.recipient_id = public.current_app_user_id()
  ) END;
$$;

-- 辞退の通知を本人が自分の参加を辞退したときだけに限り、前に抜けた人を加えたときも知らせる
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
    -- 前に抜けた人を主催者が加えたとき: 初めて加えたときと同じ知らせが本人に届く
    ELSIF OLD.participant_status = 'WITHDRAWN' AND NEW.participant_status = 'CONFIRMED' THEN
      PERFORM public.create_notification(NEW.user_id, 'PARTICIPANT_ADDED', NEW.session_id);
    -- 確定した参加者の辞退: 作成者と GM に届く。承認前の申請の辞退では作らない。
    -- GM の交代で外れたとき（ほかのトリガーの中からの更新）と、主催者が外したときは、本人の辞退ではないので作らない
    ELSIF OLD.participant_status = 'CONFIRMED' AND NEW.participant_status = 'WITHDRAWN'
      AND pg_catalog.pg_trigger_depth() = 1
      AND NEW.user_id = public.current_app_user_id() THEN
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

-- 主催者がほかの人の参加を直接書き換える操作を、申請の承認だけに限る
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
    -- ほかの人の参加に直接できるのは承認だけ。外す・加えるは、席と通知をそろえる関数で行う
    IF OLD.user_id IS DISTINCT FROM public.current_app_user_id()
      AND (
        NEW.participant_type IS DISTINCT FROM OLD.participant_type
        OR (
          NEW.participant_status IS DISTINCT FROM OLD.participant_status
          AND NOT (
            OLD.participant_status = 'PENDING'::public.participant_status
            AND NEW.participant_status = 'CONFIRMED'::public.participant_status
          )
        )
      ) THEN
      RAISE EXCEPTION 'ほかの参加者に直接行えるのは申請の承認だけです'
        USING ERRCODE = '42501';
    END IF;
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

-- 主催者が直接消せるのは、申請中の行（申請の拒否）だけ
ALTER POLICY session_participants_delete ON public.session_participants
  USING (
    user_id = (SELECT public.current_app_user_id())
    OR (
      participant_status = 'PENDING'::public.participant_status
      AND public.is_session_manager(session_id)
    )
  );

-- 確定した参加者を外し、本人に知らせる。確定した参加者でなければ、何も変えずに false を返す。
-- GM・作成者でない人の操作と、自分・作成者を外す操作は 42501、完了・中止のセッションは PT409 で拒否する。
CREATE FUNCTION public.remove_session_participant(
  p_session_id text,
  p_user_id text,
  p_message text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id text := public.current_app_user_id();
  v_phase public.session_phase;
  v_creator_id text;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to remove participants from this session'
      USING ERRCODE = '42501';
  END IF;

  -- 承認・一括拒否と同じく、参加の行 → セッションの行の順に押さえる。GM を外す操作と、別の人の GM の申請の承認が
  -- 重なったときだけは待ち合い、片方が Postgres に取り消される（辞退と承認の間と同じ。データは変わらない）
  PERFORM 1
  FROM public.session_participants
  WHERE session_id = p_session_id AND user_id = p_user_id
  FOR UPDATE;

  SELECT session_phase, created_by_id INTO v_phase, v_creator_id
  FROM public.game_sessions
  WHERE game_session_id = p_session_id
  FOR NO KEY UPDATE;

  -- 待っている間に GM が交代していることがあるので、行を押さえてからもう一度確かめる
  IF NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to remove participants from this session'
      USING ERRCODE = '42501';
  END IF;

  -- 作成者を外すとセッションの持ち主がいなくなる。自分が抜けるのは辞退で行う
  IF p_user_id IN (v_actor_id, v_creator_id) THEN
    RAISE EXCEPTION 'This participant cannot be removed'
      USING ERRCODE = '42501';
  END IF;

  IF v_phase IN ('COMPLETED', 'CANCELLED') THEN
    RAISE EXCEPTION 'Session has already ended'
      USING ERRCODE = 'PT409';
  END IF;

  -- 残りの席と GM は、参加の行のトリガーが合わせる
  UPDATE public.session_participants
  SET participant_status = 'WITHDRAWN'
  WHERE session_id = p_session_id
    AND user_id = p_user_id
    AND participant_status = 'CONFIRMED';
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.notifications (recipient_id, actor_id, type, session_id, organizer_message)
  VALUES (p_user_id, v_actor_id, 'PARTICIPANT_REMOVED', p_session_id, nullif(p_message, ''));
  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.remove_session_participant(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_session_participant(text, text, text) TO authenticated;

-- 参加していない利用者を、申請を経ずに確定した参加者として加える。本人への通知は notify_participation が作る。
-- 加えたら ADDED を返す。確定か申請中なら ALREADY_PARTICIPANT、GM がいるのに GM として加えるなら
-- KEEPER_TAKEN を返し、何も変えない。プレイヤーの席が無いときは P0001（adjust_session_remaining_seats）、
-- GM・作成者でなければ 42501、完了・中止のセッションは PT409 で拒否する。
CREATE FUNCTION public.add_session_participant(
  p_session_id text,
  p_user_id text,
  p_participant_type public.participant_type
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_phase public.session_phase;
  v_keeper_id text;
BEGIN
  IF public.current_app_user_id() IS NULL OR NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to add participants to this session'
      USING ERRCODE = '42501';
  END IF;

  -- 外す処理と同じ順に押さえる
  PERFORM 1
  FROM public.session_participants
  WHERE session_id = p_session_id AND user_id = p_user_id
  FOR UPDATE;

  SELECT session_phase, keeper_id INTO v_phase, v_keeper_id
  FROM public.game_sessions
  WHERE game_session_id = p_session_id
  FOR NO KEY UPDATE;

  IF NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to add participants to this session'
      USING ERRCODE = '42501';
  END IF;

  IF v_phase IN ('COMPLETED', 'CANCELLED') THEN
    RAISE EXCEPTION 'Session has already ended'
      USING ERRCODE = 'PT409';
  END IF;

  IF p_participant_type = 'KEEPER' AND v_keeper_id IS NOT NULL THEN
    RETURN 'KEEPER_TAKEN';
  END IF;

  -- 辞退済みの行は確定に戻す。ほかの状態の行には触らない
  INSERT INTO public.session_participants AS sp (
    session_id, user_id, participant_type, participant_status, applied_at, approved_at
  )
  VALUES (p_session_id, p_user_id, p_participant_type, 'CONFIRMED', now(), now())
  ON CONFLICT (session_id, user_id) DO UPDATE
  SET participant_type = excluded.participant_type,
    participant_status = excluded.participant_status,
    approved_at = excluded.approved_at,
    withdrawal_reason = NULL
  WHERE sp.participant_status = 'WITHDRAWN';
  IF NOT FOUND THEN
    RETURN 'ALREADY_PARTICIPANT';
  END IF;

  IF p_participant_type = 'KEEPER' THEN
    UPDATE public.game_sessions
    SET keeper_id = p_user_id
    WHERE game_session_id = p_session_id;
  END IF;
  RETURN 'ADDED';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.add_session_participant(text, text, public.participant_type) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_session_participant(text, text, public.participant_type) TO authenticated;
