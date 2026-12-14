-- 日程を確定した日時（詳細のタイムラインに「日程を○月○日に確定」を出す）
-- 既存の行は NULL のまま。NULL のときはタイムラインに確定の行を出さない
ALTER TABLE public.game_sessions
  ADD COLUMN schedule_confirmed_at timestamptz;
