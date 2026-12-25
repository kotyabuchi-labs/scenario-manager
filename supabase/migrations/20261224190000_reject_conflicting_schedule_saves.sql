-- スケジュールの提出と日程の確定で、画面を開いたあとにほかの画面で保存されていたら止める（Issue #150）。
--
-- p_last_saved_at には、画面を開いたときに読んだ保存日時を渡す。1件も無かったときは '-infinity' を渡す。
-- 省いたときは確かめない。この引数を渡さないデプロイ済みのアプリが、適用からデプロイまでの間も保存できるようにするため。
-- 引数を足すと別の関数になるので、作り直して権限も付け直す。

DROP FUNCTION public.replace_availability_time_blocks(TEXT, TEXT, JSONB);
DROP FUNCTION public.replace_confirmed_schedule_time_blocks(TEXT, TEXT, JSONB, TIMESTAMPTZ);

CREATE FUNCTION public.replace_availability_time_blocks(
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

  -- 認可チェック 3: 確定済みの参加者、または主催者（作成者・GM）であること
  IF NOT EXISTS (
    SELECT 1 FROM game_sessions gs
    WHERE gs.game_session_id = p_session_id
      AND (gs.created_by_id = v_caller OR gs.keeper_id = v_caller)
  ) AND NOT EXISTS (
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

CREATE FUNCTION public.replace_confirmed_schedule_time_blocks(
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

  -- 認可チェック 3: セッションの keeper または creator であること。
  -- 確かめてから書き終えるまでに状態が変わらないよう、行を押さえる
  SELECT session_phase INTO v_session_phase
  FROM game_sessions
  WHERE game_session_id = p_session_id
    AND (keeper_id = v_caller OR created_by_id = v_caller)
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
    schedule_confirmed_at = now()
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

REVOKE EXECUTE ON FUNCTION public.replace_availability_time_blocks(TEXT, TEXT, JSONB, TIMESTAMPTZ)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_availability_time_blocks(TEXT, TEXT, JSONB, TIMESTAMPTZ)
  TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.replace_confirmed_schedule_time_blocks(TEXT, TEXT, JSONB, TIMESTAMPTZ, TIMESTAMPTZ)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_confirmed_schedule_time_blocks(TEXT, TEXT, JSONB, TIMESTAMPTZ, TIMESTAMPTZ)
  TO authenticated, service_role;
