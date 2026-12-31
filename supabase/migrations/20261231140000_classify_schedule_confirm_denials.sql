-- 日程の確定の関数が断った理由を、アプリがエラーコードで見分けられるようにする。
-- 権限の拒否に、ほかの関数と同じ 42501 を付ける。ほかは今までと同じ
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
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  -- 認可チェック 2: 呼び出し元ユーザーIDが現在の認証ユーザーと一致すること
  v_caller := public.current_app_user_id();
  IF v_caller IS NULL OR v_caller <> p_actor_user_id THEN
    RAISE EXCEPTION 'User ID mismatch' USING ERRCODE = '42501';
  END IF;

  -- 認可チェック 3: セッションの主催者であること。
  -- 確かめてから書き終えるまでに状態が変わらないよう、行を押さえる
  SELECT session_phase INTO v_session_phase
  FROM game_sessions
  WHERE game_session_id = p_session_id
    AND v_caller = ANY (manager_ids)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not authorized to modify this session schedule'
      USING ERRCODE = '42501';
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
