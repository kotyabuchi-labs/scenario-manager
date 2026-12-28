-- 利用者が作るチャンネル構成のテンプレート（Issue #40、profile.channel-templates.*）。
-- 作った本人だけが読み書きできる。Discord Bot は service role で読む。
-- チャンネルの中身の規則は、保存する Server Action と読む Bot が同じ zod のスキーマで確かめる。

CREATE TABLE public.discord_channel_templates (
  template_id varchar(26) NOT NULL,
  owner_user_id varchar(26) NOT NULL
    REFERENCES public.users (user_id) ON DELETE CASCADE,
  name varchar(50) NOT NULL,
  channels jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT discord_channel_templates_pkey PRIMARY KEY (template_id),
  CONSTRAINT discord_channel_templates_name_check CHECK (btrim(name) <> ''),
  -- 直接書かれても、Bot が読む量が膨らまないようにする
  CONSTRAINT discord_channel_templates_channels_check CHECK (
    jsonb_typeof(channels) = 'array' AND octet_length(channels::text) <= 20000
  )
);

COMMENT ON TABLE public.discord_channel_templates IS 'Discord Bot がセッション用のチャンネルを作るときの構成。作った本人だけが使う';
COMMENT ON COLUMN public.discord_channel_templates.channels IS '作る順のチャンネルの一覧。形は src/lib/channelTemplates/schema.ts';

CREATE INDEX discord_channel_templates_owner_user_id_idx
  ON public.discord_channel_templates (owner_user_id);

ALTER TABLE public.discord_channel_templates ENABLE ROW LEVEL SECURITY;

-- 日時は DB が付ける。更新の日時は、別の画面で先に変わったかの確認に使う
REVOKE ALL ON TABLE public.discord_channel_templates FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.discord_channel_templates TO authenticated;
GRANT INSERT (template_id, owner_user_id, name, channels)
  ON TABLE public.discord_channel_templates TO authenticated;
GRANT UPDATE (name, channels) ON TABLE public.discord_channel_templates TO authenticated;

CREATE POLICY discord_channel_templates_select ON public.discord_channel_templates
  FOR SELECT TO authenticated
  USING (owner_user_id = (SELECT public.current_app_user_id()));

CREATE POLICY discord_channel_templates_insert ON public.discord_channel_templates
  FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = (SELECT public.current_app_user_id()));

CREATE POLICY discord_channel_templates_update ON public.discord_channel_templates
  FOR UPDATE TO authenticated
  USING (owner_user_id = (SELECT public.current_app_user_id()))
  WITH CHECK (owner_user_id = (SELECT public.current_app_user_id()));

CREATE POLICY discord_channel_templates_delete ON public.discord_channel_templates
  FOR DELETE TO authenticated
  USING (owner_user_id = (SELECT public.current_app_user_id()));

-- 1人20件まで（profile.decision.channel-templates-twenty）
CREATE FUNCTION public.limit_discord_channel_templates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(
    hashtextextended('limit_discord_channel_templates:' || NEW.owner_user_id, 0)
  );

  IF (
    SELECT count(*)
    FROM public.discord_channel_templates t
    WHERE t.owner_user_id = NEW.owner_user_id
  ) >= 20 THEN
    RAISE EXCEPTION 'テンプレートの上限に達しました' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.limit_discord_channel_templates() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_limit_discord_channel_templates
  BEFORE INSERT ON public.discord_channel_templates
  FOR EACH ROW EXECUTE FUNCTION public.limit_discord_channel_templates();

CREATE FUNCTION public.touch_discord_channel_template()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.touch_discord_channel_template() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_touch_discord_channel_template
  BEFORE UPDATE ON public.discord_channel_templates
  FOR EACH ROW EXECUTE FUNCTION public.touch_discord_channel_template();
