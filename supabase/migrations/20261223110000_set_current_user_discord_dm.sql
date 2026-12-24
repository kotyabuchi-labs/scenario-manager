-- プロフィール設定の「Discord DM通知」のスイッチで、受信設定と回答日時を保存する RPC（Issue #38）。
--
-- 2つの列は利用者に直接の UPDATE を許していない（0028）。この関数だけが、呼んだ人の行を1文で更新する。
-- 対象の利用者は引数で受け取らず auth.uid() から決めるので、他人の設定は変えられない。
-- p_enabled の NULL は列の NOT NULL が拒否し、回答日時も元のまま残る。
CREATE FUNCTION public.set_current_user_discord_dm(p_enabled boolean)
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

  UPDATE public.users
  SET discord_dm_enabled = p_enabled,
      discord_dm_answered_at = now(),
      updated_at = now()
  WHERE auth_user_id = v_auth_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not registered' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_current_user_discord_dm(boolean)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_current_user_discord_dm(boolean)
TO authenticated;
