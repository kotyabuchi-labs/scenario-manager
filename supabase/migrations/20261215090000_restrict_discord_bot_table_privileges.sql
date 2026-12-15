-- Discord Bot 用の3テーブルは Bot Worker が service role で読み書きするだけで、
-- 利用者（anon / authenticated）からは使わない。RLS でデータは読めないが、既定の権限が残っていると
-- GraphQL のスキーマにテーブル名と列名が見えるため、service role 以外の権限をすべて取り消す。
REVOKE ALL ON TABLE public.discord_guilds FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.discord_notification_log FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.session_discord_channels FROM PUBLIC, anon, authenticated;
