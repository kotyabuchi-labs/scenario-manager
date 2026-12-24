-- 初回ログインの登録を、プロフィールと Discord DM 通知の回答を1回で保存する RPC に一本化する（Issue #38）。
--
-- 直接 INSERT では discord_account_id に他人の ID を入れられた（Issue #207）。DM の宛先になる値なので、
-- 呼んだ人の Discord の identity からこの関数が決める。role は列の既定値（MEMBER）のまま。
-- p_dm_enabled には既定値を持たせない。NULL は列の NOT NULL が拒否するので、回答の無い登録はできない。
--
-- ユーザーIDの重複などは、一意制約の違反（23505）のまま呼び出し元に返す。
CREATE FUNCTION public.register_current_user(
  p_user_id text,
  p_user_name text,
  p_nickname text,
  p_dm_enabled boolean,
  p_bio text DEFAULT NULL,
  p_favorite_scenarios text DEFAULT NULL,
  p_image text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_user_id uuid := auth.uid();
BEGIN
  IF v_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.users (
    user_id, auth_user_id, discord_account_id, user_name, nickname, bio,
    favorite_scenarios, image, discord_dm_enabled, discord_dm_answered_at
  ) VALUES (
    p_user_id,
    v_auth_user_id,
    (
      SELECT i.provider_id
      FROM auth.identities i
      WHERE i.user_id = v_auth_user_id AND i.provider = 'discord'
      ORDER BY i.created_at
      LIMIT 1
    ),
    p_user_name,
    p_nickname,
    p_bio,
    p_favorite_scenarios,
    p_image,
    p_dm_enabled,
    now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_current_user(
  text, text, text, boolean, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_current_user(
  text, text, text, boolean, text, text, text
) TO authenticated;

-- 登録の入口を上の RPC だけにする（0028 で許可した直接の INSERT を取り消す）
DROP POLICY users_insert ON public.users;
REVOKE INSERT (
  user_id, auth_user_id, discord_account_id, user_name, nickname, bio,
  favorite_scenarios, image
) ON public.users FROM authenticated;
