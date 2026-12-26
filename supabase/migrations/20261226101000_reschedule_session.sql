-- 主催者が確定した日程を取り消し、日程の調整をやり直せるようにする（Issue #22・#387）。

-- 日程の再調整を始めた日時。日程を確定し直すと空に戻る。
-- 初めての調整と、確定したあとの再調整を見分けるために使う
ALTER TABLE public.game_sessions ADD COLUMN rescheduled_at timestamptz;

ALTER TABLE public.notifications
  DROP CONSTRAINT notifications_organizer_message_check,
  ADD CONSTRAINT notifications_organizer_message_check CHECK (
    organizer_message IS NULL
    OR (
      type IN (
        'APPLICATION_REJECTED',
        'PARTICIPANT_REMOVED',
        'SCHEDULE_REQUESTED_ON_RESCHEDULE'
      )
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
        'SCHEDULE_REQUESTED_ON_RESCHEDULE',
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

-- 日程を確定し直したら、再調整中の印を外す。引数・戻り値・権限は変えない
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

-- 確定した日程を取り消して調整中に戻し、操作した人を除く確定した参加者に知らせる。
-- p_kept_time_block_ids の日程（実際に遊んだ日）だけは残す。参加者が提出したスケジュールには触らない。
-- GM・作成者でない人の操作は 42501、日程が確定していないか完了・中止のセッションは PT409、
-- 残す日程にそのセッションのものでないか開始前のものが混ざれば 22023 で拒否する。
CREATE FUNCTION public.reschedule_session(
  p_session_id text,
  p_kept_time_block_ids text[],
  p_message text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id text := public.current_app_user_id();
  v_session_phase public.session_phase;
  v_schedule_phase public.schedule_phase;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to reschedule this session'
      USING ERRCODE = '42501';
  END IF;

  -- 日程の確定（replace_confirmed_schedule_time_blocks）と同じく、セッションの行を押さえてから日程を書き換える
  SELECT session_phase, schedule_phase INTO v_session_phase, v_schedule_phase
  FROM public.game_sessions
  WHERE game_session_id = p_session_id
  FOR UPDATE;

  -- 待っている間に GM が交代していることがあるので、行を押さえてからもう一度確かめる
  IF NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to reschedule this session'
      USING ERRCODE = '42501';
  END IF;

  IF v_session_phase IN ('COMPLETED', 'CANCELLED') OR v_schedule_phase <> 'CONFIRMED' THEN
    RAISE EXCEPTION 'Session schedule cannot be reopened in the current phase'
      USING ERRCODE = 'PT409';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(p_kept_time_block_ids) AS kept (id)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.game_schedule_time_blocks b
      WHERE b.game_schedule_time_block_id = kept.id
        AND b.session_id = p_session_id
        AND b.start_at <= now()
    )
  ) THEN
    RAISE EXCEPTION 'Only started time blocks of this session can be kept'
      USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.game_schedule_time_blocks
  WHERE session_id = p_session_id
    AND game_schedule_time_block_id <> ALL (coalesce(p_kept_time_block_ids, '{}'));

  -- 再調整の前から開いていた確定画面の保存を、競合として止める
  UPDATE public.game_schedule_time_blocks
  SET updated_at = now()
  WHERE session_id = p_session_id;

  -- 進行中から始めたときは、参加者がスケジュールを出し直せる準備中に戻す
  UPDATE public.game_sessions
  SET
    schedule_phase = 'ADJUSTING',
    schedule_date = NULL,
    -- 作成時の候補の日時。残すと、日程が無いときの代わりとして、流れた日がシナリオの詳細に出る
    scheduled_at = NULL,
    schedule_confirmed_at = NULL,
    rescheduled_at = now(),
    session_phase = CASE
      WHEN session_phase = 'IN_PROGRESS' THEN 'PREPARATION'::public.session_phase
      ELSE session_phase
    END
  WHERE game_session_id = p_session_id;

  INSERT INTO public.notifications (recipient_id, actor_id, type, session_id, organizer_message)
  SELECT user_id, v_actor_id, 'SCHEDULE_REQUESTED_ON_RESCHEDULE', p_session_id, nullif(p_message, '')
  FROM public.session_participants
  WHERE session_id = p_session_id
    AND participant_status = 'CONFIRMED'
    AND user_id <> v_actor_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reschedule_session(text, text[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reschedule_session(text, text[], text) TO authenticated;
