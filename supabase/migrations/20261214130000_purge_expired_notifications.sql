-- 作られてから180日を過ぎた通知を、既読・未読を問わず毎日1回削除する（lifecycle.retention）。
-- アプリは service_role の鍵を持たないので、削除は DB の中の定期処理（pg_cron）で行う。
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

CREATE FUNCTION public.purge_expired_notifications()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.notifications
  WHERE created_at < now() - interval '180 days';
$$;

REVOKE EXECUTE ON FUNCTION public.purge_expired_notifications() FROM PUBLIC, anon, authenticated;

-- 毎日 18:00 UTC（日本時間の 3:00）に動かす。同じ名前の job は置き換わる。
SELECT cron.schedule(
  'purge-expired-notifications',
  '0 18 * * *',
  'SELECT public.purge_expired_notifications()'
);
