-- 確定した日程の開始時刻を過ぎた募集中・準備中のセッションを、進行中へ進める（Issue #143）。
-- schedule_date は、確定した日程のうちいちばん早い開始時刻を UTC で持つ。
CREATE FUNCTION public.start_due_sessions()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.game_sessions
  SET session_phase = 'IN_PROGRESS'
  WHERE session_phase IN ('RECRUITING', 'PREPARATION')
    AND schedule_phase = 'CONFIRMED'
    AND schedule_date <= now() AT TIME ZONE 'UTC';
$$;

REVOKE EXECUTE ON FUNCTION public.start_due_sessions() FROM PUBLIC, anon, authenticated;

-- 開始時刻は必ず毎時0分か30分なので（game_schedule_time_blocks の CHECK）、10分ごとに動かせば開始と同時に進む。
-- 実行に失敗しても、次の10分後に進む。
SELECT cron.schedule(
  'start-due-sessions',
  '*/10 * * * *',
  'SELECT public.start_due_sessions()'
);
