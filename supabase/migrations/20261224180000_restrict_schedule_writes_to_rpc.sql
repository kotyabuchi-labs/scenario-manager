-- スケジュールの提出と日程の確定を、状態を確かめる RPC だけで行えるようにする（Issue #134）。
--
-- 2つの表の書き込みのポリシーは、本人・主催者であることは確かめるが、セッションの状態は確かめない。
-- アプリは RPC（SECURITY DEFINER）でしか書かないので、表への直接の書き込みは許可ごと外す。

DROP POLICY session_availability_time_blocks_insert ON public.session_availability_time_blocks;
DROP POLICY session_availability_time_blocks_update ON public.session_availability_time_blocks;
DROP POLICY session_availability_time_blocks_delete ON public.session_availability_time_blocks;
DROP POLICY game_schedule_time_blocks_insert ON public.game_schedule_time_blocks;
DROP POLICY game_schedule_time_blocks_update ON public.game_schedule_time_blocks;
DROP POLICY game_schedule_time_blocks_delete ON public.game_schedule_time_blocks;

REVOKE INSERT, UPDATE, DELETE ON public.session_availability_time_blocks FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.game_schedule_time_blocks FROM authenticated;

-- 開催日時と日程の状態も日程の一部なので、セッションの表では主催者が画面で変える列だけを許可する。
-- 列を足したときは、画面から直接変えるものだけをここと同じ形で許可する。
REVOKE UPDATE ON public.game_sessions FROM authenticated;
GRANT UPDATE (
  session_name, session_description, max_participant_count, remaining_seat_count,
  is_beginner_friendly, visibility, scenario_id, session_memo,
  session_phase, completed_at, completion_note, cancel_reason
) ON public.game_sessions TO authenticated;

-- 日程の確定にも、準備中であることの確認を足す。引数・戻り値・権限は変えない。
CREATE OR REPLACE FUNCTION public.replace_confirmed_schedule_time_blocks(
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
