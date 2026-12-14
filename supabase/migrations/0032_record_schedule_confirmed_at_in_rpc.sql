-- 日程を確定・再編集したとき、確定した日時 schedule_confirmed_at を同じトランザクションで記録する
-- 引数・戻り値・認可チェック・権限は 0022 のまま（CREATE OR REPLACE なので GRANT は保たれる）
CREATE OR REPLACE FUNCTION replace_confirmed_schedule_time_blocks(
  p_session_id TEXT,
  p_actor_user_id TEXT,
  p_time_blocks JSONB,
  p_schedule_date TIMESTAMPTZ
)
RETURNS SETOF game_schedule_time_blocks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller TEXT;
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

  -- 認可チェック 3: セッションの keeper または creator であること
  IF NOT EXISTS (
    SELECT 1 FROM game_sessions
    WHERE game_session_id = p_session_id
      AND (keeper_id = v_caller OR created_by_id = v_caller)
  ) THEN
    RAISE EXCEPTION 'Not authorized to modify this session schedule';
  END IF;

  -- game_sessions の schedule_date / schedule_phase を更新
  UPDATE game_sessions
  SET
    schedule_date  = p_schedule_date,
    schedule_phase = 'CONFIRMED',
    -- 日程を確定した日時（詳細のタイムラインに出す）。確定と同じトランザクションで記録する
    schedule_confirmed_at = now()
  WHERE game_session_id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found';
  END IF;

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
