-- セッションで使うチャンネル構成のテンプレート（sessions.channel-template.*）。
-- 主催者がセッションに選んでおき、Discord Bot が `/channels` でテンプレートを省いたときに使う。
-- 今の本番のコードは、適用後もそのまま動く（足した列は NULL 可、足した引数は既定値つき）。

-- 行が無いセッションは標準。テンプレートが消えると行も消え、標準に戻る
CREATE TABLE public.session_channel_templates (
  session_id varchar(26) NOT NULL
    REFERENCES public.game_sessions (game_session_id) ON DELETE CASCADE,
  preset_id varchar(32),
  template_id varchar(26)
    REFERENCES public.discord_channel_templates (template_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_channel_templates_pkey PRIMARY KEY (session_id),
  CONSTRAINT session_channel_templates_preset_id_check CHECK (preset_id IN ('simple', 'text_only')),
  CONSTRAINT session_channel_templates_one_check CHECK (num_nonnulls(preset_id, template_id) = 1)
);

COMMENT ON TABLE public.session_channel_templates IS 'セッションに選んだチャンネル構成。行が無ければ標準。読み書きは関数だけが行う';
COMMENT ON COLUMN public.session_channel_templates.preset_id IS '既定のテンプレート（src/lib/channelTemplates/presets.ts）。標準は行を持たない';

CREATE INDEX session_channel_templates_template_id_idx
  ON public.session_channel_templates (template_id);

ALTER TABLE public.session_channel_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.session_channel_templates FROM PUBLIC, anon, authenticated;

-- 使ったテンプレートがあとで消えても、作成済みのセッションに名前を出せるようにする
ALTER TABLE public.session_discord_channels ADD COLUMN template_name varchar(50);
COMMENT ON COLUMN public.session_discord_channels.template_name IS '作成に使ったテンプレートの名前。分からない行は NULL';

UPDATE public.session_discord_channels c
SET template_name = CASE c.template_id
  WHEN 'standard' THEN '標準'
  WHEN 'simple' THEN 'シンプル'
  WHEN 'text_only' THEN 'テキストのみ'
  ELSE (
    SELECT t.name
    FROM public.discord_channel_templates t
    WHERE t.template_id = c.template_id
  )
END;

-- 選んだ構成を書く。呼び出し元の関数が、セッションを変えてよい人かを先に確かめる。
-- p_template は既定のテンプレートの ID か、p_user_id が作ったテンプレートの ID。NULL は標準
CREATE FUNCTION public.write_session_channel_template(
  p_session_id text,
  p_user_id text,
  p_template text
)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_preset_id text;
BEGIN
  IF p_template IS NULL OR p_template = 'standard' THEN
    DELETE FROM public.session_channel_templates
    WHERE session_id = p_session_id;
    RETURN;
  END IF;

  IF p_template IN ('simple', 'text_only') THEN
    v_preset_id := p_template;
  ELSE
    -- 書き終えるまでに消されないよう、行を押さえる。ほかの人のものと、無いものは区別しない
    PERFORM 1
    FROM public.discord_channel_templates t
    WHERE t.template_id = p_template
      AND t.owner_user_id = p_user_id
    FOR KEY SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Channel template not found' USING ERRCODE = 'PT404';
    END IF;
  END IF;

  INSERT INTO public.session_channel_templates (session_id, preset_id, template_id)
  VALUES (
    p_session_id,
    v_preset_id,
    CASE WHEN v_preset_id IS NULL THEN p_template END
  )
  ON CONFLICT (session_id) DO UPDATE
  SET preset_id = excluded.preset_id,
      template_id = excluded.template_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.write_session_channel_template(text, text, text)
  FROM PUBLIC, anon, authenticated;

-- 主催者が、セッションの構成を選び直す
CREATE FUNCTION public.set_session_channel_template(p_session_id text, p_template text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_created boolean;
BEGIN
  IF NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to choose the channel template' USING ERRCODE = '42501';
  END IF;

  -- 確かめてから書き終えるまでに作成が完了しないよう、作成の記録を押さえる
  SELECT c.is_ready INTO v_is_created
  FROM public.session_discord_channels c
  WHERE c.session_id = p_session_id
  FOR UPDATE;
  IF v_is_created THEN
    RAISE EXCEPTION 'Channels are already created' USING ERRCODE = 'PT409';
  END IF;

  PERFORM public.write_session_channel_template(
    p_session_id, public.current_app_user_id(), p_template
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_session_channel_template(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_session_channel_template(text, text) TO authenticated;

-- セッションの構成を主催者にだけ返す（ほかの人には0行）。
-- ほかの主催者のテンプレートは、名前と作った人の名前だけを返し、中身は返さない
CREATE FUNCTION public.get_session_channel_template(p_session_id text)
RETURNS TABLE (
  template text,
  template_name text,
  owner_name text,
  is_created boolean,
  created_template_name text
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
    CASE WHEN c.is_ready THEN c.template_name END::text
  FROM public.game_sessions gs
  LEFT JOIN public.session_channel_templates s ON s.session_id = gs.game_session_id
  LEFT JOIN public.discord_channel_templates t ON t.template_id = s.template_id
  LEFT JOIN public.users u ON u.user_id = t.owner_user_id
  LEFT JOIN public.session_discord_channels c ON c.session_id = gs.game_session_id
  WHERE gs.game_session_id = p_session_id
    AND public.current_app_user_id() = ANY (gs.manager_ids);
$$;

REVOKE EXECUTE ON FUNCTION public.get_session_channel_template(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_session_channel_template(text) TO authenticated;

-- 自分のテンプレートごとに、これからチャンネルを作るときに使うセッションの数を返す。
-- ほかの主催者のセッションも数えるので、RLS の範囲では求められない。0件のものは返さない
CREATE FUNCTION public.count_channel_template_sessions()
RETURNS TABLE (template_id text, session_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT t.template_id::text, count(*)::integer
  FROM public.discord_channel_templates t
  JOIN public.session_channel_templates s ON s.template_id = t.template_id
  JOIN public.game_sessions gs ON gs.game_session_id = s.session_id
  WHERE t.owner_user_id = public.current_app_user_id()
    AND gs.session_phase NOT IN ('COMPLETED', 'CANCELLED')
    AND NOT EXISTS (
      SELECT 1
      FROM public.session_discord_channels c
      WHERE c.session_id = s.session_id
        AND c.is_ready
    )
  GROUP BY t.template_id;
$$;

REVOKE EXECUTE ON FUNCTION public.count_channel_template_sessions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.count_channel_template_sessions() TO authenticated;

-- セッションの作成と同時に構成を選べるようにする。引数が変わるので作り直す
DROP FUNCTION public.create_session_transaction(
  TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER, TEXT, BOOLEAN,
  public.session_visibility, public.participant_type, JSONB, JSONB
);

CREATE FUNCTION public.create_session_transaction(
  p_game_session_id TEXT,
  p_user_id TEXT,
  p_session_name TEXT,
  p_session_description TEXT,
  p_scenario_id TEXT,
  p_scheduled_at TIMESTAMPTZ,
  p_recruited_player_count INTEGER,
  p_tools TEXT,
  p_is_beginner_friendly BOOLEAN,
  p_visibility session_visibility,
  p_creator_participant_type participant_type,
  p_initial_availability_time_blocks JSONB,
  p_invited_members JSONB,
  p_channel_template TEXT DEFAULT NULL
)
RETURNS TABLE (
  game_session_id TEXT,
  session_name TEXT,
  session_phase session_phase,
  scenario_id TEXT,
  scheduled_at TIMESTAMPTZ,
  recruited_player_count INTEGER,
  tools TEXT,
  is_beginner_friendly BOOLEAN,
  visibility session_visibility
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auth_uid TEXT := auth.uid()::text;
  v_auth_role TEXT := auth.role();
  v_user_id TEXT;
  v_initial_time_blocks JSONB;
  v_invited JSONB;
  v_requested_player_seats INTEGER := GREATEST(COALESCE(p_recruited_player_count, 0), 0);
  v_initial_confirmed_non_spectator_count INTEGER := 0;
  v_initial_confirmed_player_count INTEGER := 0;
  v_invalid_user_ids TEXT[];
  v_keeper_id TEXT;
  v_has_invalid_time_block BOOLEAN := FALSE;
BEGIN
  -- ── バリデーション ──────────────────────────────────────

  -- セッションIDのULID形式チェック（26文字の英数大文字）
  IF p_game_session_id IS NULL
    OR char_length(p_game_session_id) <> 26
    OR p_game_session_id !~ '^[0-9A-Z]{26}$'
  THEN
    RAISE EXCEPTION 'セッションIDの形式が不正です'
      USING ERRCODE = 'P0002';
  END IF;

  v_initial_time_blocks := COALESCE(p_initial_availability_time_blocks, '[]'::jsonb);
  v_invited := COALESCE(p_invited_members, '[]'::jsonb);

  -- 候補日時IDのULID形式チェック（NULL値も不正として検出）
  IF jsonb_array_length(v_initial_time_blocks) > 0 THEN
    SELECT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_initial_time_blocks) AS s
      WHERE COALESCE(trim(s->>'startAt'), '') <> ''
        AND COALESCE(trim(s->>'endAt'), '') <> ''
        AND (
          (s->>'availabilityTimeBlockId') IS NULL
          OR char_length(s->>'availabilityTimeBlockId') <> 26
          OR (s->>'availabilityTimeBlockId') !~ '^[0-9A-Z]{26}$'
        )
    ) INTO v_has_invalid_time_block;

    IF v_has_invalid_time_block THEN
      RAISE EXCEPTION '候補日時IDの形式が不正です'
        USING ERRCODE = 'P0002';
    END IF;
  END IF;

  -- ── 認証・認可 ──────────────────────────────────────────

  IF v_auth_role = 'service_role' THEN
    v_user_id := p_user_id;
  ELSE
    IF v_auth_uid IS NULL THEN
      RAISE EXCEPTION 'ログインが必要です';
    END IF;

    SELECT u.user_id INTO v_user_id
    FROM users u
    WHERE u.user_id = p_user_id
      AND u.auth_user_id = v_auth_uid::uuid;

    IF v_user_id IS NULL THEN
      RAISE EXCEPTION 'ユーザーが見つかりません';
    END IF;
  END IF;

  -- 招待メンバーの存在確認（userId が NULL のメンバーも不正として検出）
  IF jsonb_array_length(v_invited) > 0 THEN
    SELECT array_agg(COALESCE((m->>'userId')::text, '(null)'))
    INTO v_invalid_user_ids
    FROM jsonb_array_elements(v_invited) AS m
    WHERE (m->>'userId') IS NULL
      OR (
        (m->>'userId')::text <> v_user_id
        AND NOT EXISTS (
          SELECT 1 FROM users u WHERE u.user_id = (m->>'userId')::text
        )
      );

    IF v_invalid_user_ids IS NOT NULL AND array_length(v_invalid_user_ids, 1) > 0 THEN
      RAISE EXCEPTION '招待メンバーに存在しないユーザーが含まれています: %', v_invalid_user_ids
        USING ERRCODE = 'P0003';
    END IF;
  END IF;

  -- ── GM ──────────────────────────────────────────────────

  -- 作成者が GM でなければ、GM として招待した人をセッションの GM にする。
  -- 複数いるときは、招待の並びで最初の人にする
  IF p_creator_participant_type = 'KEEPER' THEN
    v_keeper_id := v_user_id;
  ELSE
    SELECT (m.value->>'userId')::text
    INTO v_keeper_id
    FROM jsonb_array_elements(v_invited) WITH ORDINALITY AS m(value, position)
    WHERE (m.value->>'participantType') = 'KEEPER'
      AND (m.value->>'userId')::text <> v_user_id
    ORDER BY m.position
    LIMIT 1;
  END IF;

  -- ── 参加者カウント ──────────────────────────────────────

  v_initial_confirmed_non_spectator_count :=
    CASE WHEN p_creator_participant_type IN ('KEEPER', 'PLAYER') THEN 1 ELSE 0 END
    + COALESCE((
      SELECT COUNT(*)::INTEGER
      FROM jsonb_array_elements(v_invited) AS m
      WHERE (m->>'userId')::text <> v_user_id
        AND (m->>'participantType') IN ('KEEPER', 'PLAYER')
    ), 0);

  -- INSERT トリガーが CONFIRMED PLAYER を自動カウントするため、
  -- 初期値にはトリガーが差し引く分を上乗せしておく
  v_initial_confirmed_player_count :=
    CASE WHEN p_creator_participant_type = 'PLAYER' THEN 1 ELSE 0 END
    + COALESCE((
      SELECT COUNT(*)::INTEGER
      FROM jsonb_array_elements(v_invited) AS m
      WHERE (m->>'userId')::text <> v_user_id
        AND (m->>'participantType') = 'PLAYER'
    ), 0);

  -- ── INSERT ──────────────────────────────────────────────

  INSERT INTO game_sessions (
    game_session_id,
    session_name,
    session_description,
    scenario_id,
    keeper_id,
    created_by_id,
    session_phase,
    scheduled_at,
    recruited_player_count,
    max_participant_count,
    remaining_seat_count,
    tools,
    is_beginner_friendly,
    visibility
  ) VALUES (
    p_game_session_id,
    p_session_name,
    p_session_description,
    p_scenario_id,
    v_keeper_id,
    v_user_id,
    'RECRUITING',
    p_scheduled_at,
    p_recruited_player_count,
    v_initial_confirmed_non_spectator_count + v_requested_player_seats,
    -- トリガーが初期 PLAYER を差し引くため、その分を上乗せ
    v_requested_player_seats + v_initial_confirmed_player_count,
    p_tools,
    p_is_beginner_friendly,
    p_visibility
  );

  -- 作成者を参加者として追加
  INSERT INTO session_participants (
    session_id,
    user_id,
    participant_type,
    participant_status,
    applied_at,
    approved_at
  ) VALUES (
    p_game_session_id,
    v_user_id,
    p_creator_participant_type,
    'CONFIRMED',
    now(),
    now()
  );

  -- 初期候補日時の登録
  IF jsonb_array_length(v_initial_time_blocks) > 0 THEN
    INSERT INTO session_availability_time_blocks (
      availability_time_block_id,
      session_id,
      user_id,
      start_at,
      end_at
    )
    SELECT
      (s->>'availabilityTimeBlockId')::text,
      p_game_session_id,
      v_user_id,
      (s->>'startAt')::timestamptz,
      (s->>'endAt')::timestamptz
    FROM jsonb_array_elements(v_initial_time_blocks) AS s
    WHERE COALESCE(trim(s->>'startAt'), '') <> ''
      AND COALESCE(trim(s->>'endAt'), '') <> '';
  END IF;

  -- 招待メンバーの追加
  IF jsonb_array_length(v_invited) > 0 THEN
    INSERT INTO session_participants (
      session_id,
      user_id,
      participant_type,
      participant_status,
      applied_at,
      approved_at
    )
    SELECT
      p_game_session_id,
      (m->>'userId')::text,
      (m->>'participantType')::participant_type,
      'CONFIRMED',
      now(),
      now()
    FROM jsonb_array_elements(v_invited) AS m
    WHERE (m->>'userId')::text <> v_user_id;
  END IF;

  -- ── Discord のチャンネル構成 ────────────────────────────

  PERFORM public.write_session_channel_template(p_game_session_id, v_user_id, p_channel_template);

  -- ── 結果返却 ────────────────────────────────────────────

  RETURN QUERY
    SELECT
      gs.game_session_id::text,
      gs.session_name,
      gs.session_phase,
      gs.scenario_id::text,
      gs.scheduled_at,
      gs.recruited_player_count,
      gs.tools,
      gs.is_beginner_friendly,
      gs.visibility
    FROM game_sessions gs
    WHERE gs.game_session_id = p_game_session_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_session_transaction(
  TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER, TEXT, BOOLEAN,
  public.session_visibility, public.participant_type, JSONB, JSONB, TEXT
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_session_transaction(
  TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER, TEXT, BOOLEAN,
  public.session_visibility, public.participant_type, JSONB, JSONB, TEXT
) TO authenticated, service_role;
