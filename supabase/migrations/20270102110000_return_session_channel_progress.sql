-- セッションのチャンネル構成と一緒に、チャンネルを作成中かと、Discord で開くチャンネルも返す（sessions.channel-create.progress.other-screen・done.open-discord）。
-- 作成中は、Bot が記録を取ってから20分まで。途中で止まった作成は、Bot の定期処理が10分を過ぎたものから片付けて記録ごと消す。
-- 開くチャンネルは、最初のテキストチャンネル。無ければ NULL を返し、画面は開く操作を出さない。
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
  unlinked_user_ids text[],
  is_creating boolean,
  created_guild_id text,
  open_channel_id text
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
    coalesce(c.is_ready, false),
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
    ),
    coalesce(NOT c.is_ready, false),
    c.guild_id::text,
    (
      SELECT e.channel ->> 'channel_id'
      FROM jsonb_array_elements(c.channels) WITH ORDINALITY AS e(channel, position)
      WHERE e.channel ->> 'kind' = 'text'
      ORDER BY e.position
      LIMIT 1
    )
  FROM public.game_sessions gs
  LEFT JOIN public.session_channel_templates s ON s.session_id = gs.game_session_id
  LEFT JOIN public.discord_channel_templates t ON t.template_id = s.template_id
  LEFT JOIN public.users u ON u.user_id = t.owner_user_id
  LEFT JOIN public.session_discord_channels c
    ON c.session_id = gs.game_session_id
    AND (c.is_ready OR c.created_at > now() - interval '20 minutes')
  WHERE gs.game_session_id = p_session_id
    AND public.current_app_user_id() = ANY (gs.manager_ids);
$$;

REVOKE EXECUTE ON FUNCTION public.get_session_channel_template(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_session_channel_template(text) TO authenticated;
