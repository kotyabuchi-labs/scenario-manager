-- 主催者だけ・主催者と本人だけに見せる値を読む関数を足す（Issue #144）。
--
-- アプリの読み方を、先にこの関数へ切り替える。

-- 登録済みかどうかだけは、セッションを見られる全員に見せる
ALTER TABLE public.session_participants
  ADD COLUMN has_character_sheet boolean NOT NULL
  GENERATED ALWAYS AS (COALESCE(character_sheet_url, '') <> '') STORED;

-- 主催者でなければ0行
CREATE FUNCTION public.get_session_manager_notes(p_session_id text)
RETURNS TABLE (session_memo text, completion_note text, cancel_reason text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT gs.session_memo, gs.completion_note, gs.cancel_reason
  FROM public.game_sessions gs
  WHERE gs.game_session_id = p_session_id
    AND public.is_session_manager(p_session_id);
$$;

-- 主催者には全員の分、それ以外には本人の分だけ
CREATE FUNCTION public.get_session_participant_private_fields(p_session_id text)
RETURNS TABLE (
  user_id text,
  character_sheet_url text,
  application_message text,
  withdrawal_reason text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    sp.user_id::text,
    sp.character_sheet_url,
    sp.application_message,
    sp.withdrawal_reason
  FROM public.session_participants sp
  WHERE sp.session_id = p_session_id
    AND (
      sp.user_id = (SELECT public.current_app_user_id())
      OR (SELECT public.is_session_manager(p_session_id))
    );
$$;

REVOKE ALL ON FUNCTION public.get_session_manager_notes(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_session_participant_private_fields(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_session_manager_notes(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_session_participant_private_fields(text) TO authenticated;
