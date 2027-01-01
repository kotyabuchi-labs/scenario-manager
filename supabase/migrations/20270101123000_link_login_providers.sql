-- Google でもログインでき、あとから Discord を連携できるようにするための関数。
-- どれも対象の利用者を引数で受け取らず auth.uid() から決めるので、他人の行には届かない。

-- 連携した Discord アカウントの番号を利用者の行に写す。Bot と DM 通知は、この番号で利用者を見つける。
-- Discord の identity が無ければ何も変えない。ほかの利用者が同じ番号を持っていれば、一意制約の違反（23505）を返す。
CREATE FUNCTION public.sync_current_user_discord_account()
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

  UPDATE public.users u
  SET discord_account_id = i.provider_id,
      updated_at = now()
  FROM (
    SELECT provider_id
    FROM auth.identities
    WHERE user_id = v_auth_user_id AND provider = 'discord'
    ORDER BY created_at
    LIMIT 1
  ) i
  WHERE u.auth_user_id = v_auth_user_id
    AND u.discord_account_id IS DISTINCT FROM i.provider_id;
END;
$$;

-- 登録を終えていない本人の認証の記録を消し、使っていたアカウントを空ける。
-- 残すと、そのアカウントをあとから登録済みの利用者に連携できない。
--
-- public.users から auth.users への外部キーは無い。別のタブの登録と重なったときに、消えた記録を指す
-- 利用者の行が残らないよう、消す側と登録する側（register_current_user）が同じ auth.users の行を押さえる。
CREATE FUNCTION public.discard_current_unregistered_account()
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

  PERFORM 1 FROM auth.users WHERE id = v_auth_user_id FOR UPDATE;

  IF EXISTS (
    SELECT 1 FROM public.users WHERE auth_user_id = v_auth_user_id
  ) THEN
    RAISE EXCEPTION 'User already registered' USING ERRCODE = '42501';
  END IF;

  DELETE FROM auth.users WHERE id = v_auth_user_id;
END;
$$;

-- Discord を連携していない人の登録では、DM 通知の回答を保存しない（受信しない・未回答のまま）。
-- あとから連携したときに、今ある確認のダイアログで答えてもらう。
CREATE OR REPLACE FUNCTION public.register_current_user(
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
  v_discord_account_id text;
BEGIN
  IF v_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  -- 認証の記録を消したあとも、発行済みのトークンは期限まで使える。消えた記録では登録させない
  PERFORM 1 FROM auth.users WHERE id = v_auth_user_id FOR KEY SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT i.provider_id
  INTO v_discord_account_id
  FROM auth.identities i
  WHERE i.user_id = v_auth_user_id AND i.provider = 'discord'
  ORDER BY i.created_at
  LIMIT 1;

  INSERT INTO public.users (
    user_id, auth_user_id, discord_account_id, user_name, nickname, bio,
    favorite_scenarios, image, discord_dm_enabled, discord_dm_answered_at
  ) VALUES (
    p_user_id,
    v_auth_user_id,
    v_discord_account_id,
    p_user_name,
    p_nickname,
    p_bio,
    p_favorite_scenarios,
    p_image,
    CASE WHEN v_discord_account_id IS NULL THEN false ELSE p_dm_enabled END,
    CASE WHEN v_discord_account_id IS NOT NULL THEN now() END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sync_current_user_discord_account()
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_current_user_discord_account()
TO authenticated;

REVOKE ALL ON FUNCTION public.discard_current_unregistered_account()
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.discard_current_unregistered_account()
TO authenticated;
