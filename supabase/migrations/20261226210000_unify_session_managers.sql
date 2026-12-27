-- セッションの主催者を1つの列にまとめ、作成者と GM の権限をそろえる
-- （sessions.decision.participation-managers-equal・new-invited-keepers-equal）。
--
-- 主催者は、GM の枠で参加が確定している人の全員と作成者。GM に外された作成者は、GM がいる間は含めない。
-- 誰が主催者かは manager_ids だけで決め、関数・行の規則・アプリの絞り込みが同じ列を見る。

ALTER TABLE public.game_sessions
  ADD COLUMN manager_ids text[] NOT NULL DEFAULT '{}',
  -- 作成者を参加者から外した日時。作成者の参加が再び確定したら消す。利用者には読ませない
  ADD COLUMN creator_removed_at timestamptz;

GRANT SELECT (manager_ids) ON public.game_sessions TO anon, authenticated;

-- 行を書くたびに求め直すので、書き込まれた値は使わない。
-- 更新では行を押さえたあとに参加者を読むため、同時に変わっても最後の更新が両方を見る
CREATE FUNCTION public.set_session_managers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_manager_ids text[];
BEGIN
  SELECT array_agg(k.user_id ORDER BY k.user_id <> coalesce(NEW.keeper_id, ''), k.user_id)
  INTO v_manager_ids
  FROM (
    SELECT NEW.keeper_id::text AS user_id
    WHERE NEW.keeper_id IS NOT NULL
    UNION
    SELECT sp.user_id::text
    FROM public.session_participants sp
    WHERE sp.session_id = NEW.game_session_id
      AND sp.participant_type = 'KEEPER'
      AND sp.participant_status = 'CONFIRMED'
  ) k;

  -- GM がいなければ、外された作成者でも主催者に戻す。管理する人のいないセッションを作らないため
  IF v_manager_ids IS NULL THEN
    v_manager_ids := ARRAY[NEW.created_by_id::text];
  ELSIF NEW.creator_removed_at IS NULL AND NEW.created_by_id <> ALL (v_manager_ids) THEN
    v_manager_ids := v_manager_ids || NEW.created_by_id::text;
  END IF;

  NEW.manager_ids := v_manager_ids;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_session_managers() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_set_session_managers
  BEFORE INSERT OR UPDATE ON public.game_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_session_managers();

-- GM の枠の参加と作成者の参加が変わったら、セッションの行を書いて主催者を求め直す
CREATE FUNCTION public.refresh_session_managers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_was_keeper boolean := false;
  v_is_keeper boolean := false;
  v_confirmed_user_id text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    v_was_keeper := OLD.participant_type = 'KEEPER' AND OLD.participant_status = 'CONFIRMED';
  END IF;
  IF TG_OP <> 'DELETE' THEN
    v_is_keeper := NEW.participant_type = 'KEEPER' AND NEW.participant_status = 'CONFIRMED';
    IF NEW.participant_status = 'CONFIRMED' THEN
      v_confirmed_user_id := NEW.user_id;
    END IF;
  END IF;

  UPDATE public.game_sessions
  SET creator_removed_at = CASE
    WHEN created_by_id = v_confirmed_user_id THEN NULL
    ELSE creator_removed_at
  END
  WHERE game_session_id = coalesce(NEW.session_id, OLD.session_id)
    AND (
      v_was_keeper <> v_is_keeper
      OR (created_by_id = v_confirmed_user_id AND creator_removed_at IS NOT NULL)
    );
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.refresh_session_managers() FROM PUBLIC, anon, authenticated;

-- トリガーは名前順に動く。辞退の通知（trg_notify_participation）を、主催者と GM がそろったあとの相手に送るため、
-- 主催者の求め直しと GM の引き継ぎを、名前で通知より前に置く
CREATE TRIGGER trg_keep_session_managers
  AFTER INSERT OR DELETE OR UPDATE OF participant_type, participant_status
  ON public.session_participants
  FOR EACH ROW EXECUTE FUNCTION public.refresh_session_managers();

-- GM が抜けたら、GM の枠で残っている人のうち最も早く確定した人を GM にする。いなければ空にする
CREATE OR REPLACE FUNCTION public.vacate_session_keeper()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- 2人の GM が同時に抜けても、抜けた人を GM にしないよう、行を押さえてから残っている人を読む
  PERFORM 1
  FROM public.game_sessions
  WHERE game_session_id = OLD.session_id
  FOR NO KEY UPDATE;

  UPDATE public.game_sessions
  SET keeper_id = (
    SELECT sp.user_id
    FROM public.session_participants sp
    WHERE sp.session_id = OLD.session_id
      AND sp.participant_type = 'KEEPER'
      AND sp.participant_status = 'CONFIRMED'
    ORDER BY sp.approved_at, sp.user_id
    LIMIT 1
  )
  WHERE game_session_id = OLD.session_id
    AND keeper_id = OLD.user_id;
  RETURN NULL;
END;
$$;

-- 既存のセッションの主催者を埋める。GM の枠の人が残っているのに GM が空の行には、上と同じ規則で GM を入れる。
-- 内容の変更ではないので、更新日時は変えない
ALTER TABLE public.game_sessions DISABLE TRIGGER trg_touch_game_session_updated_at;

UPDATE public.game_sessions gs
SET keeper_id = coalesce(gs.keeper_id, (
  SELECT sp.user_id
  FROM public.session_participants sp
  WHERE sp.session_id = gs.game_session_id
    AND sp.participant_type = 'KEEPER'
    AND sp.participant_status = 'CONFIRMED'
  ORDER BY sp.approved_at, sp.user_id
  LIMIT 1
));

ALTER TABLE public.game_sessions ENABLE TRIGGER trg_touch_game_session_updated_at;

ALTER TRIGGER trg_vacate_session_keeper_on_withdrawal ON public.session_participants
  RENAME TO trg_keep_session_keeper_on_withdrawal;
ALTER TRIGGER trg_vacate_session_keeper_on_delete ON public.session_participants
  RENAME TO trg_keep_session_keeper_on_delete;

CREATE OR REPLACE FUNCTION public.is_session_manager(p_session_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.game_sessions gs
    WHERE gs.game_session_id = p_session_id
      AND public.current_app_user_id() = ANY (gs.manager_ids)
  );
$$;

ALTER POLICY game_sessions_update ON public.game_sessions
  USING ((SELECT public.current_app_user_id()) = ANY (manager_ids))
  WITH CHECK ((SELECT public.current_app_user_id()) = ANY (manager_ids));

ALTER POLICY game_schedule_time_blocks_select ON public.game_schedule_time_blocks
  USING (
    public.is_session_manager(session_id)
    OR EXISTS (
      SELECT 1
      FROM public.session_participants sp
      WHERE sp.session_id = game_schedule_time_blocks.session_id
        AND sp.user_id = (SELECT public.current_app_user_id())
        AND sp.participant_status = 'CONFIRMED'::public.participant_status
    )
  );

ALTER POLICY session_availability_time_blocks_select ON public.session_availability_time_blocks
  USING (
    public.is_session_manager(session_id)
    OR EXISTS (
      SELECT 1
      FROM public.session_participants sp
      WHERE sp.session_id = session_availability_time_blocks.session_id
        AND sp.user_id = (SELECT public.current_app_user_id())
        AND sp.participant_status = 'CONFIRMED'::public.participant_status
    )
  );

CREATE OR REPLACE FUNCTION public.notify_session_managers(
  p_session_id text,
  p_type public.notification_type
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_manager_id text;
BEGIN
  FOR v_manager_id IN
    SELECT unnest(manager_ids)
    FROM public.game_sessions
    WHERE game_session_id = p_session_id
  LOOP
    PERFORM public.create_notification(v_manager_id, p_type, p_session_id);
  END LOOP;
END;
$$;

-- GM が作成者を外せるようにする。ほかは今までと同じ
CREATE OR REPLACE FUNCTION public.remove_session_participant(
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

  -- 自分が抜けるのは辞退で行う。作成者を外せるのは、作成者でない主催者（GM）なので、管理する人は必ず残る
  IF p_user_id = v_actor_id THEN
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

  IF p_user_id = v_creator_id THEN
    UPDATE public.game_sessions
    SET creator_removed_at = now()
    WHERE game_session_id = p_session_id;
  END IF;

  INSERT INTO public.notifications (recipient_id, actor_id, type, session_id, organizer_message)
  VALUES (p_user_id, v_actor_id, 'PARTICIPANT_REMOVED', p_session_id, nullif(p_message, ''));
  RETURN true;
END;
$$;

-- 下の2つは、主催者の確かめ方だけを変える
CREATE OR REPLACE FUNCTION public.replace_availability_time_blocks(
  p_session_id TEXT,
  p_user_id TEXT,
  p_time_blocks JSONB,
  p_last_saved_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS SETOF session_availability_time_blocks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller TEXT;
BEGIN
  -- 認可チェック 1: 認証済みであること
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  -- 認可チェック 2: 対象のユーザーが呼び出し元本人であること
  v_caller := public.current_app_user_id();
  IF v_caller IS NULL OR v_caller <> p_user_id THEN
    RAISE EXCEPTION 'User ID mismatch' USING ERRCODE = '42501';
  END IF;

  -- 認可チェック 3: 確定済みの参加者、または主催者であること
  IF NOT public.is_session_manager(p_session_id) AND NOT EXISTS (
    SELECT 1 FROM session_participants sp
    WHERE sp.session_id = p_session_id
      AND sp.user_id = v_caller
      AND sp.participant_status = 'CONFIRMED'
  ) THEN
    RAISE EXCEPTION 'Not authorized to submit availability for this session'
      USING ERRCODE = '42501';
  END IF;

  -- 同じ人の2つの保存が重なったら、後の保存は先の保存が終わるまで待つ
  PERFORM 1 FROM game_sessions WHERE game_session_id = p_session_id FOR NO KEY UPDATE;

  -- 状態チェック: 日程を調整中で、募集中か準備中であること
  IF NOT EXISTS (
    SELECT 1 FROM game_sessions gs
    WHERE gs.game_session_id = p_session_id
      AND gs.schedule_phase = 'ADJUSTING'
      AND gs.session_phase IN ('RECRUITING', 'PREPARATION')
  ) THEN
    RAISE EXCEPTION 'Availability cannot be submitted in the current phase'
      USING ERRCODE = '22023';
  END IF;

  -- 競合チェック: 画面を開いたあとに、ほかの画面で保存されていないこと
  IF p_last_saved_at <> (
    SELECT COALESCE(max(updated_at), '-infinity')
    FROM session_availability_time_blocks
    WHERE session_id = p_session_id
      AND user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'Saved from another screen' USING ERRCODE = 'PT409';
  END IF;

  -- 既存の候補日時を削除
  DELETE FROM session_availability_time_blocks
  WHERE session_id = p_session_id
    AND user_id = p_user_id;

  -- 新しい候補日時がある場合のみ挿入
  IF p_time_blocks IS NOT NULL AND jsonb_array_length(p_time_blocks) > 0 THEN
    RETURN QUERY
      INSERT INTO session_availability_time_blocks (
        availability_time_block_id,
        session_id,
        user_id,
        start_at,
        end_at
      )
      SELECT
        (s->>'availabilityTimeBlockId')::text,
        p_session_id,
        p_user_id,
        (s->>'startAt')::timestamptz,
        (s->>'endAt')::timestamptz
      FROM jsonb_array_elements(p_time_blocks) AS s
      RETURNING *;
  END IF;

  RETURN;
END;
$$;

CREATE OR REPLACE FUNCTION public.replace_confirmed_schedule_time_blocks(
  p_session_id TEXT,
  p_actor_user_id TEXT,
  p_time_blocks JSONB,
  p_schedule_date TIMESTAMPTZ,
  p_last_saved_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS SETOF game_schedule_time_blocks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller TEXT;
  v_session_phase public.session_phase;
BEGIN
  -- 認可チェック 1: 認証済みであること
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 認可チェック 2: 呼び出し元ユーザーIDが現在の認証ユーザーと一致すること
  v_caller := public.current_app_user_id();
  IF v_caller IS NULL OR v_caller <> p_actor_user_id THEN
    RAISE EXCEPTION 'User ID mismatch';
  END IF;

  -- 認可チェック 3: セッションの主催者であること。
  -- 確かめてから書き終えるまでに状態が変わらないよう、行を押さえる
  SELECT session_phase INTO v_session_phase
  FROM game_sessions
  WHERE game_session_id = p_session_id
    AND v_caller = ANY (manager_ids)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not authorized to modify this session schedule';
  END IF;

  -- 状態チェック: 準備中であること
  IF v_session_phase <> 'PREPARATION' THEN
    RAISE EXCEPTION 'Schedule cannot be confirmed in the current phase'
      USING ERRCODE = '22023';
  END IF;

  -- 競合チェック: 画面を開いたあとに、ほかの画面で保存されていないこと
  IF p_last_saved_at <> (
    SELECT COALESCE(max(updated_at), '-infinity')
    FROM game_schedule_time_blocks
    WHERE session_id = p_session_id
  ) THEN
    RAISE EXCEPTION 'Saved from another screen' USING ERRCODE = 'PT409';
  END IF;

  -- game_sessions の schedule_date / schedule_phase を更新
  UPDATE game_sessions
  SET
    schedule_date  = p_schedule_date,
    schedule_phase = 'CONFIRMED',
    -- 日程を確定した日時（詳細のタイムラインに出す）。確定と同じトランザクションで記録する
    schedule_confirmed_at = now(),
    rescheduled_at = NULL
  WHERE game_session_id = p_session_id;

  -- 既存の確定日程を削除
  DELETE FROM game_schedule_time_blocks
  WHERE session_id = p_session_id;

  -- 新しい確定日程を挿入
  RETURN QUERY
    INSERT INTO game_schedule_time_blocks (
      game_schedule_time_block_id,
      session_id,
      start_at,
      end_at,
      block_order,
      created_by
    )
    SELECT
      (s->>'gameScheduleTimeBlockId')::text,
      p_session_id,
      (s->>'startAt')::timestamptz,
      (s->>'endAt')::timestamptz,
      (s->>'blockOrder')::integer,
      p_actor_user_id
    FROM jsonb_array_elements(p_time_blocks) AS s
    RETURNING *;
END;
$$;
