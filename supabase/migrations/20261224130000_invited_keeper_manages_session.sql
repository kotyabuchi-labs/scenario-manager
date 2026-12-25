-- セッションを作るときに GM として招待した人を、そのセッションの GM（主催者）にする
-- （sessions.new.rule.invited-keeper）。既存のセッションは変えない。
CREATE OR REPLACE FUNCTION create_session_transaction(
  p_game_session_id TEXT,
  p_user_id TEXT,
  p_session_name TEXT,
  p_session_description TEXT,
  p_scenario_id TEXT,
  p_scheduled_at TIMESTAMP,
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
  scheduled_at TIMESTAMP,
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

-- GM が辞退したら、セッションの GM を空にする（sessions.participation.rule.keeper-withdraw-vacates）。
-- 作成者でない GM は、これで主催者の操作もできなくなる。
CREATE FUNCTION public.vacate_session_keeper()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.game_sessions
  SET keeper_id = NULL
  WHERE game_session_id = OLD.session_id
    AND keeper_id = OLD.user_id;
  RETURN NULL;
END;
$$;

-- トリガーからだけ使う。RPC から呼べないようにする
REVOKE EXECUTE ON FUNCTION public.vacate_session_keeper() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_vacate_session_keeper_on_withdrawal
  AFTER UPDATE OF participant_status ON public.session_participants
  FOR EACH ROW
  WHEN (
    OLD.participant_status = 'CONFIRMED'
    AND NEW.participant_status <> 'CONFIRMED'
  )
  EXECUTE FUNCTION public.vacate_session_keeper();

CREATE TRIGGER trg_vacate_session_keeper_on_delete
  AFTER DELETE ON public.session_participants
  FOR EACH ROW
  WHEN (OLD.participant_status = 'CONFIRMED')
  EXECUTE FUNCTION public.vacate_session_keeper();

-- 作成者でない GM も主催者としてセッションを更新できるので、作成者と GM の列は、
-- 利用者の更新では変えられないようにする（変えるのは、上の関数のような DB の中の処理だけ）
CREATE FUNCTION public.guard_game_session_managers()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated')
    AND (
      NEW.created_by_id IS DISTINCT FROM OLD.created_by_id
      OR NEW.keeper_id IS DISTINCT FROM OLD.keeper_id
    ) THEN
    RAISE EXCEPTION 'セッションの作成者と GM は変更できません'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_game_session_managers() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_guard_game_session_managers
  BEFORE UPDATE ON public.game_sessions
  FOR EACH ROW EXECUTE FUNCTION public.guard_game_session_managers();
