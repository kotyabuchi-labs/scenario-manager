-- セッションの行を変えたら、更新日時も必ず変える。
--
-- 基本情報の保存・フェーズの変更・完了は、画面を開いたときの更新日時と今の値を比べて、
-- ほかで更新されていれば止める。更新日時は作成時にしか入らず、この比較が効いていなかった。

CREATE FUNCTION public.touch_game_session_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.touch_game_session_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_touch_game_session_updated_at
  BEFORE UPDATE ON public.game_sessions
  FOR EACH ROW EXECUTE FUNCTION public.touch_game_session_updated_at();
