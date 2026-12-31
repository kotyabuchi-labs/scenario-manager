-- チャンネル構成のテンプレートの共有（profile.channel-templates-share.*）。
-- リンクか ID を知っている人にだけ、名前・作った人の名前・中身を返す。
-- 表と関数を足すだけなので、今の本番のコードは適用後もそのまま動く。

-- 行があるテンプレートだけが共有中。共有を止めるときは行を消すので、次に始めると新しい ID になる
CREATE TABLE public.discord_channel_template_shares (
  template_id varchar(26) NOT NULL
    REFERENCES public.discord_channel_templates (template_id) ON DELETE CASCADE,
  share_id varchar(12) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT discord_channel_template_shares_pkey PRIMARY KEY (template_id),
  CONSTRAINT discord_channel_template_shares_share_id_key UNIQUE (share_id),
  CONSTRAINT discord_channel_template_shares_share_id_check
    CHECK (share_id ~ '^[0-9A-HJKMNP-TV-Z]{12}$')
);

COMMENT ON TABLE public.discord_channel_template_shares IS '共有中のテンプレートと、その ID。作るのは関数だけが行う';
COMMENT ON COLUMN public.discord_channel_template_shares.share_id IS '見分けにくい I・L・O・U を除く英数字32種の12文字。区切りの「-」は含まない';

ALTER TABLE public.discord_channel_template_shares ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.discord_channel_template_shares FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.discord_channel_template_shares TO authenticated;

CREATE POLICY discord_channel_template_shares_select ON public.discord_channel_template_shares
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.discord_channel_templates t
    WHERE t.template_id = discord_channel_template_shares.template_id
      AND t.owner_user_id = (SELECT public.current_app_user_id())
  ));

CREATE POLICY discord_channel_template_shares_delete ON public.discord_channel_template_shares
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.discord_channel_templates t
    WHERE t.template_id = discord_channel_template_shares.template_id
      AND t.owner_user_id = (SELECT public.current_app_user_id())
  ));

-- 自分のテンプレートの共有を始め、ID を返す。共有中ならいまの ID を返す。
-- ID は DB が作り、呼び出し側には選ばせない
CREATE FUNCTION public.share_channel_template(p_template_id text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_random bytea := extensions.gen_random_bytes(12);
  v_share_id text;
BEGIN
  -- 書き終えるまでに消されないよう、行を押さえる。ほかの人のものと、無いものは区別しない
  PERFORM 1
  FROM public.discord_channel_templates t
  WHERE t.template_id = p_template_id
    AND t.owner_user_id = public.current_app_user_id()
  FOR KEY SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Channel template not found' USING ERRCODE = 'PT404';
  END IF;

  -- 1バイトの下の5ビットで1文字を選ぶ。32種なので偏らない
  SELECT string_agg(
    substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', (get_byte(v_random, i) & 31) + 1, 1), ''
  )
  INTO v_share_id
  FROM generate_series(0, 11) AS i;

  INSERT INTO public.discord_channel_template_shares AS s (template_id, share_id)
  VALUES (p_template_id, v_share_id)
  ON CONFLICT (template_id) DO UPDATE SET share_id = s.share_id
  RETURNING s.share_id INTO v_share_id;

  RETURN v_share_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.share_channel_template(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.share_channel_template(text) TO authenticated;

-- 共有中のテンプレートの内容を、ID を知っているログイン済みの利用者に返す。
-- 止めた ID と存在しない ID は、どちらも0行を返して区別しない
CREATE FUNCTION public.get_shared_channel_template(p_share_id text)
RETURNS TABLE (name text, owner_name text, channels jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT t.name::text, u.nickname::text, t.channels
  FROM public.discord_channel_template_shares s
  JOIN public.discord_channel_templates t ON t.template_id = s.template_id
  JOIN public.users u ON u.user_id = t.owner_user_id
  WHERE s.share_id = p_share_id
    AND public.current_app_user_id() IS NOT NULL;
$$;

REVOKE EXECUTE ON FUNCTION public.get_shared_channel_template(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_shared_channel_template(text) TO authenticated;
