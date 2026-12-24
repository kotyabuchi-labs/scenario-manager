-- 利用者の公開しない列（認証の ID・Discord のアカウント ID・DM の受信設定と回答日時）を、本人以外から読めなくする（Issue #193）。
--
-- users_select のポリシーは全行を公開する（プロフィールは誰でも見られる）。行の制限では列を守れないので、
-- 表単位の SELECT を外し、公開する列だけを列単位で許可する。許可の無い列は、取得のほか絞り込みや並べ替えにも使えない。
-- 列を足したときは、公開すると決めたものだけをここと同じ形で許可する。
REVOKE SELECT ON public.users FROM anon, authenticated;
GRANT SELECT (
  user_id, user_name, nickname, bio, image, role, favorite_scenarios,
  lastlogin_at, created_at, updated_at
) ON public.users TO anon, authenticated;

-- ログイン中の本人の行を、公開しない列も含めて返す。未登録なら0行。
-- 対象の利用者は引数で受け取らず auth.uid() から決めるので、他人の行は読めない。
CREATE FUNCTION public.get_current_user()
RETURNS SETOF public.users
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.*
  FROM public.users u
  WHERE u.auth_user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.get_current_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_user() TO authenticated;
