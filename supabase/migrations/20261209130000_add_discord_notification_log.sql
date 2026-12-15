-- Discord Bot の通知送信記録（二重送信の防止）
-- notification_key は「種別:対象ID:宛先...」形式。Bot Worker が service role で読み書きする。
CREATE TABLE IF NOT EXISTS public.discord_notification_log (
  notification_key varchar(200) PRIMARY KEY NOT NULL,
  is_delivered boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.discord_notification_log IS 'Discord Bot の通知送信記録';
COMMENT ON COLUMN public.discord_notification_log.is_delivered IS 'false は送信失敗（DM 拒否など）。再送はしない';

ALTER TABLE public.discord_notification_log ENABLE ROW LEVEL SECURITY;
