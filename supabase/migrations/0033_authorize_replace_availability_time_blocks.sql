-- 空き時間（スケジュール）を全置換する RPC に、呼び出し元の確認を足す
--
-- 0020 の replace_availability_time_blocks は SECURITY DEFINER で RLS を通らないのに、
-- 引数の p_user_id が呼び出した本人かを確かめていなかった。PostgREST の
-- /rest/v1/rpc/replace_availability_time_blocks を直接呼ぶと、ログイン済みの誰でも
-- ほかの人の空き時間を消したり書き換えたりできた。
--
-- アプリ（sessions/[id]/schedule/availability/actions.ts の saveAvailabilityTimeBlocksAction）と
-- 同じ条件を関数の中でも確かめる:
--   1. 認証済みであること
--   2. p_user_id が呼び出し元の users.user_id と一致すること
--   3. そのセッションの確定済みの参加者、または主催者（作成者・GM）であること
--   4. 日程を調整中（schedule_phase = ADJUSTING）で、募集中か準備中であること
-- 書き方は 0032 の replace_confirmed_schedule_time_blocks に合わせる。
-- 引数と戻り値は 0020 のまま（CREATE OR REPLACE なので既存の GRANT は保たれる）。

CREATE OR REPLACE FUNCTION replace_availability_time_blocks(
  p_session_id TEXT,
  p_user_id TEXT,
  p_time_blocks JSONB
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

-- Supabase は public の新しい関数の EXECUTE を anon にも直接与えるため、
-- PUBLIC から外すだけでは未ログインの呼び出しが残る。書き込みの RPC は anon から明示的に外す
-- （どれも関数の中で認証を確かめているが、多重の防御として）。
REVOKE EXECUTE ON FUNCTION replace_availability_time_blocks(TEXT, TEXT, JSONB)
  FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION replace_confirmed_schedule_time_blocks(TEXT, TEXT, JSONB, TIMESTAMPTZ)
  FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION create_session_transaction(
  TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMP, INTEGER, TEXT, BOOLEAN,
  session_visibility, participant_type, JSONB, JSONB
) FROM PUBLIC, anon;
