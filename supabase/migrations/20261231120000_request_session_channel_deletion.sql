-- 主催者が頼んだチャンネルの削除（sessions.channel-delete.*）。
-- 依頼を記録し、Discord Bot がチャンネルを消す。
-- 今の本番のコードは、適用後もそのまま動く（足した列は NULL 可、関数の戻り値は列が増えるだけ）。

ALTER TABLE public.session_discord_channels
  ADD COLUMN deletion_requested_at timestamptz,
  ADD COLUMN deletion_failed_at timestamptz;

COMMENT ON COLUMN public.session_discord_channels.deletion_requested_at IS '主催者が削除を頼んだ日時。NULL でなければ削除中で、Bot が消し終えると行ごと消える';
COMMENT ON COLUMN public.session_discord_channels.deletion_failed_at IS '頼まれた削除を Bot があきらめた日時。もう一度頼むと NULL に戻る';

-- 削除の依頼を記録する。Bot のコマンドは利用者の JWT を持たないので、頼んだ人を引数で受け取る。
-- p_category_id を渡すと、確認したときのチャンネルが作り直されていれば断る
CREATE FUNCTION public.write_session_channel_deletion(
  p_session_id text,
  p_user_id text,
  p_category_id text
)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_category_id text;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.game_sessions gs
    WHERE gs.game_session_id = p_session_id
      AND p_user_id = ANY (gs.manager_ids)
  ) THEN
    RAISE EXCEPTION 'Not authorized to delete the channels' USING ERRCODE = '42501';
  END IF;

  SELECT c.category_id INTO v_category_id
  FROM public.session_discord_channels c
  WHERE c.session_id = p_session_id
    AND c.is_ready
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Channels are not created' USING ERRCODE = 'PT404';
  END IF;
  IF p_category_id IS NOT NULL AND v_category_id IS DISTINCT FROM p_category_id THEN
    RAISE EXCEPTION 'Channels are recreated' USING ERRCODE = 'PT409';
  END IF;

  -- 依頼済みなら、最初に頼んだ時刻のままにする
  UPDATE public.session_discord_channels c
  SET deletion_requested_at = now(),
      deletion_failed_at = NULL
  WHERE c.session_id = p_session_id
    AND c.deletion_requested_at IS NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.write_session_channel_deletion(text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.write_session_channel_deletion(text, text, text) TO service_role;

-- 主催者が、アプリから削除を頼む
CREATE FUNCTION public.request_session_channel_deletion(p_session_id text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.write_session_channel_deletion(
    p_session_id, public.current_app_user_id(), NULL
  );
$$;

REVOKE EXECUTE ON FUNCTION public.request_session_channel_deletion(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_session_channel_deletion(text) TO authenticated;

-- 削除の状態と、残っているチャンネルの数も返す。戻り値の列が変わるので作り直す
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
  is_deletion_failed boolean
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
    c.deletion_failed_at IS NOT NULL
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
