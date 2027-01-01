-- セッションのチャンネル構成と一緒に、Discord を連携していない確定した参加者も返す（auth.providers.session-unlinked-*）。
-- users.discord_account_id はほかの人から読めない列なので、主催者にだけ返るこの関数で、連携の有無だけを渡す。
-- 今の本番のコードは、適用後もそのまま動く（関数の戻り値は列が増えるだけ）。戻り値の列が変わるので作り直す

DROP FUNCTION public.get_session_channel_template(text);

CREATE FUNCTION public.get_session_channel_template(p_session_id text)
RETURNS TABLE (
  template text,
  template_name text,
  owner_name text,
  is_created boolean,
  created_template_name text,
  channel_count integer,
  is_deleting boolean,
  is_deletion_failed boolean,
  unlinked_user_ids text[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    coalesce(s.template_id, s.preset_id, 'standard')::text,
    t.name::text,
    CASE WHEN t.owner_user_id <> public.current_app_user_id() THEN u.nickname END::text,
    c.session_id IS NOT NULL,
    c.template_name::text,
    coalesce(jsonb_array_length(c.channels), 0),
    c.deletion_requested_at IS NOT NULL,
    c.deletion_failed_at IS NOT NULL,
    ARRAY(
      SELECT p.user_id::text
      FROM public.session_participants p
      JOIN public.users pu ON pu.user_id = p.user_id
      WHERE p.session_id = gs.game_session_id
        AND p.participant_status = 'CONFIRMED'
        AND pu.discord_account_id IS NULL
    )
  FROM public.game_sessions gs
  LEFT JOIN public.session_channel_templates s ON s.session_id = gs.game_session_id
  LEFT JOIN public.discord_channel_templates t ON t.template_id = s.template_id
  LEFT JOIN public.users u ON u.user_id = t.owner_user_id
  LEFT JOIN public.session_discord_channels c
    ON c.session_id = gs.game_session_id
    AND c.is_ready
  WHERE gs.game_session_id = p_session_id
    AND public.current_app_user_id() = ANY (gs.manager_ids);
$$;

REVOKE EXECUTE ON FUNCTION public.get_session_channel_template(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_session_channel_template(text) TO authenticated;
