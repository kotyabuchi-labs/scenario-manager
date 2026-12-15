-- Discord Bot を導入したサーバー（guild）ごとの設定
-- Bot Worker が service role で読み書きする。利用者からの直接アクセスは想定しないため、
-- RLS を有効にしてポリシーは作らない（anon / authenticated からは見えない）。
CREATE TABLE IF NOT EXISTS public.discord_guilds (
  guild_id varchar(32) PRIMARY KEY NOT NULL,
  notify_channel_id varchar(32),
  is_reminder_enabled boolean NOT NULL DEFAULT true,
  configured_by_discord_id varchar(32) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.discord_guilds IS 'Discord Bot 導入サーバーの設定';
COMMENT ON COLUMN public.discord_guilds.notify_channel_id IS '新着シナリオ等を投稿するチャンネルID。NULLなら投稿しない';
COMMENT ON COLUMN public.discord_guilds.configured_by_discord_id IS '最後に /setup を実行した Discord ユーザーID';

ALTER TABLE public.discord_guilds ENABLE ROW LEVEL SECURITY;
