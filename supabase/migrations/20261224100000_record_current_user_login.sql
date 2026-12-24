-- ログインのたびに最終ログインを記録する RPC（Issue #197）。
--
-- lastlogin_at は利用者に直接の UPDATE を許していない（0028）。この関数だけが、呼んだ人の行に今の時刻を入れる。
-- 対象の利用者も時刻も引数で受け取らないので、他人の記録や、好きな日時への書き換えはできない。
-- プロフィールの変更ではないので、updated_at は変えない。
CREATE FUNCTION public.record_current_user_login()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.users
  SET lastlogin_at = now()
  WHERE auth_user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not registered' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_current_user_login() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_current_user_login() TO authenticated;

-- 初回の登録では、行を作った時がログインした時になる（すでにある行は、次のログインまで空のまま）。
ALTER TABLE public.users ALTER COLUMN lastlogin_at SET DEFAULT now();
