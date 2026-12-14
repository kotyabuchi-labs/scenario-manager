-- Discord Bot から DM で通知を受け取るかどうか（本人の同意）
-- 初期値はオフ。同意を設定する画面ができるまでは全員オフ扱いで、DM は送らない。
-- discord_dm_answered_at が NULL の人（登録済みで未回答）には、画面の実装後に次回ログイン時の確認を1回出す予定（Issue #38）。
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS discord_dm_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS discord_dm_answered_at timestamptz;

COMMENT ON COLUMN public.users.discord_dm_enabled IS 'Discord Bot からの DM 通知を受け取るか（本人の同意。初期値オフ）';
COMMENT ON COLUMN public.users.discord_dm_answered_at IS 'DM 通知の確認に答えた日時。NULL は未回答';
