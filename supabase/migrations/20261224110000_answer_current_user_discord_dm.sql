-- 登録済みで未回答の利用者が、DM通知の確認に答えたときの RPC（Issue #38）。
--
-- 最初の回答だけを保存する。回答済みの行は条件に当たらず、設定も回答日時も変えずに false を返す。
-- 複数のタブから同時に呼ばれても、後の UPDATE は行のロックを待ってから条件を見直すので、保存は1回になる。
-- 何度でも変えられる設定画面の set_current_user_discord_dm とは分けておく。
-- 対象の利用者は引数で受け取らず auth.uid() から決めるので、他人の回答は保存できない。
CREATE FUNCTION public.answer_current_user_discord_dm(p_enabled boolean)
RETURNS boolean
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
  WHERE auth_user_id = v_auth_user_id
    AND discord_dm_answered_at IS NULL;

  IF FOUND THEN
    RETURN true;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.users WHERE auth_user_id = v_auth_user_id
  ) THEN
    RAISE EXCEPTION 'User not registered' USING ERRCODE = 'P0002';
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.answer_current_user_discord_dm(boolean)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.answer_current_user_discord_dm(boolean)
TO authenticated;
