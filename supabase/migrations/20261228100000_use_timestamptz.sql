-- 時差を持たない日時の列（timestamp without time zone）を、すべて timestamptz に変える。
--
-- 時差の無い列は、API から「2027-01-10T11:00:00」のように時差の付かない文字列で返る。
-- 読む側が実行環境の時刻として読むと、UTC で動く本番でだけ9時間ずれる。
-- 保存されている値は UTC なので、UTC として読み替える（指す瞬間は変わらない）。
--
-- 表ごとに書き直しが起き、このファイルが終わるまで13の表の読み書きが待たされる（ACCESS EXCLUSIVE）。

-- ----------------------------------------------------------------------------
-- 1. 列の型を変える間だけ、列を条件に使うポリシーを外す
-- ----------------------------------------------------------------------------
DROP POLICY session_participants_select_anon ON public.session_participants;
DROP POLICY session_participants_select_authenticated ON public.session_participants;

-- ----------------------------------------------------------------------------
-- 2. 列の型を変える（既定値の now() は、変換の式が残らないように付け直す）
-- ----------------------------------------------------------------------------
ALTER TABLE public.feedback_comments
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.feedback_votes
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.feedbacks
  ALTER COLUMN resolved_at TYPE timestamptz USING resolved_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.game_sessions
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now(),
  ALTER COLUMN scheduled_at TYPE timestamptz USING scheduled_at AT TIME ZONE 'UTC',
  ALTER COLUMN schedule_date TYPE timestamptz USING schedule_date AT TIME ZONE 'UTC';

ALTER TABLE public.scenario_systems
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.scenarios
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.session_links
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.session_participants
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now(),
  ALTER COLUMN applied_at TYPE timestamptz USING applied_at AT TIME ZONE 'UTC',
  ALTER COLUMN approved_at TYPE timestamptz USING approved_at AT TIME ZONE 'UTC';

ALTER TABLE public.tags
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.user_reviews
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.user_scenario_preferences
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.users
  ALTER COLUMN lastlogin_at DROP DEFAULT,
  ALTER COLUMN lastlogin_at TYPE timestamptz USING lastlogin_at AT TIME ZONE 'UTC',
  ALTER COLUMN lastlogin_at SET DEFAULT now(),
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.video_links
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at DROP DEFAULT,
  ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at SET DEFAULT now();

-- ----------------------------------------------------------------------------
-- 3. 外したポリシーを、同じ条件で作り直す
-- ----------------------------------------------------------------------------
CREATE POLICY session_participants_select_anon ON public.session_participants
  FOR SELECT TO anon
  USING (
    (
      participant_status = 'CONFIRMED'::public.participant_status
      OR (
        participant_status = 'WITHDRAWN'::public.participant_status
        AND approved_at >= applied_at
      )
    )
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
    )
  );

CREATE POLICY session_participants_select_authenticated ON public.session_participants
  FOR SELECT TO authenticated
  USING (
    (
      participant_status = 'CONFIRMED'::public.participant_status
      OR (
        participant_status = 'WITHDRAWN'::public.participant_status
        AND approved_at >= applied_at
      )
      OR user_id = (SELECT public.current_app_user_id())
      OR public.is_session_manager(session_id)
    )
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
    )
  );

-- ----------------------------------------------------------------------------
-- 4. 時差の無い UTC に直していた関数を、now() をそのまま使う形にする
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.limit_feedback_posts()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  -- 数える基準になる日時なので、送られた値を使わず今の時刻で記録する
  NEW.created_at := now();

  IF public.is_moderator() THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('limit_feedback_posts:' || NEW.user_id, 0)
  );

  -- 日本時間の同じ日に10件まで
  IF (
    SELECT count(*)
    FROM public.feedbacks f
    WHERE f.user_id = NEW.user_id
      AND f.created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Tokyo')
        AT TIME ZONE 'Asia/Tokyo'
  ) >= 10 THEN
    RAISE EXCEPTION '1日の投稿の上限に達しました' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.limit_feedback_comments()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  NEW.created_at := now();

  IF public.is_moderator() THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('limit_feedback_comments:' || NEW.user_id, 0)
  );

  -- 直近1時間に20件まで
  IF (
    SELECT count(*)
    FROM public.feedback_comments c
    WHERE c.user_id = NEW.user_id
      AND c.created_at >= now() - interval '1 hour'
  ) >= 20 THEN
    RAISE EXCEPTION '1時間のコメントの上限に達しました' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_due_sessions()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.game_sessions
  SET session_phase = 'IN_PROGRESS'
  WHERE session_phase IN ('RECRUITING', 'PREPARATION')
    AND schedule_phase = 'CONFIRMED'
    AND schedule_date <= now();
$$;

CREATE OR REPLACE FUNCTION public.limit_scenario_creation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  -- 数える基準になる日時なので、送られた値を使わず今の時刻で記録する
  NEW.created_at := now();

  IF public.is_moderator() THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('limit_scenario_creation:' || NEW.created_by_id, 0)
  );

  -- 直近1時間に5件まで
  IF (
    SELECT count(*)
    FROM public.scenarios s
    WHERE s.created_by_id = NEW.created_by_id
      AND s.created_at >= now() - interval '1 hour'
  ) >= 5 THEN
    RAISE EXCEPTION '1時間の登録の上限に達しました' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_scenario(
  p_scenario_id text,
  p_name text,
  p_scenario_system_id text,
  p_handout_type public.handout_type,
  p_author text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_min_player integer DEFAULT NULL,
  p_max_player integer DEFAULT NULL,
  p_min_playtime integer DEFAULT NULL,
  p_max_playtime integer DEFAULT NULL,
  p_scenario_image_url text DEFAULT NULL,
  p_distribute_url text DEFAULT NULL,
  p_tag_ids text[] DEFAULT '{}',
  p_keeps_image boolean DEFAULT false
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id text := public.current_app_user_id();
  v_creator_id text;
  v_previous_image_url text;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized to update this scenario' USING ERRCODE = '42501';
  END IF;

  -- 同時の編集が、項目とタグを混ぜて残さないように行を押さえる
  SELECT s.created_by_id, s.scenario_image_url
  INTO v_creator_id, v_previous_image_url
  FROM public.scenarios s
  WHERE s.scenario_id = p_scenario_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Scenario not found' USING ERRCODE = 'P0002';
  END IF;

  -- 登録者が退会したシナリオは登録者が無いので、運営だけが直せる
  IF v_creator_id IS DISTINCT FROM v_actor_id AND NOT public.is_moderator() THEN
    RAISE EXCEPTION 'Not authorized to update this scenario' USING ERRCODE = '42501';
  END IF;

  UPDATE public.scenarios
  SET
    name = p_name,
    scenario_system_id = p_scenario_system_id,
    handout_type = p_handout_type,
    author = p_author,
    description = p_description,
    min_player = p_min_player,
    max_player = p_max_player,
    min_playtime = p_min_playtime,
    max_playtime = p_max_playtime,
    scenario_image_url = CASE
      WHEN p_keeps_image THEN scenario_image_url ELSE p_scenario_image_url
    END,
    distribute_url = p_distribute_url,
    updated_at = now()
  WHERE scenario_id = p_scenario_id;

  DELETE FROM public.scenario_tags WHERE scenario_id = p_scenario_id;
  INSERT INTO public.scenario_tags (scenario_id, tag_id)
  SELECT p_scenario_id, t.tag_id
  FROM unnest(p_tag_ids) AS t(tag_id);

  RETURN v_previous_image_url;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. 引数と戻り値の型が変わるので、セッションを作る関数を作り直す
-- ----------------------------------------------------------------------------
DROP FUNCTION public.create_session_transaction(
  TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMP, INTEGER, TEXT, BOOLEAN,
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
  p_invited_members JSONB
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
  public.session_visibility, public.participant_type, JSONB, JSONB
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_session_transaction(
  TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER, TEXT, BOOLEAN,
  public.session_visibility, public.participant_type, JSONB, JSONB
) TO authenticated, service_role;
