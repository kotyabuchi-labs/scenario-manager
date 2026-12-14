-- ============================================================
-- 0024: シナリオ検索の絞り込みを DB 関数に移す
-- ============================================================
-- これまではアプリ側で「含む／除外するシナリオ ID」を集め、REST の URL に
-- in / not in として全件並べていた。件数が増えると次の問題が起きる:
--   1. URL の長さの上限を超えて検索が失敗する
--   2. scenario_tags などの取得が PostgREST の既定上限（1000 行）で黙って切り捨てられ、結果が誤る
-- 絞り込みをすべて EXISTS / NOT EXISTS で DB 内に閉じる。
--
-- 呼び出し側は .rpc('search_scenarios', 引数, { count: 'exact' }) に
-- .select（system・タグの埋め込み）/ .order / .range を続けて使う（SETOF scenarios を返すため）。
-- 引数は POST の本文で送られるので、URL の長さに依存しない。
--
-- 個人の分類（お気に入り・プレイ済み）は current_app_user_id() で呼び出し元の利用者を求める。
-- 利用者 ID を引数で受け取らないため、他人の記録で絞り込むことはできない。
-- ============================================================

-- LIKE の特殊文字（\ % _）をエスケープする。ESCAPE '\' と組み合わせて使う
CREATE OR REPLACE FUNCTION public.escape_like_pattern(p_value TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT replace(replace(replace(p_value, '\', '\\'), '%', '\%'), '_', '\_');
$$;

CREATE OR REPLACE FUNCTION public.search_scenarios(
  -- システム（いずれか）／除外
  p_system_ids TEXT[] DEFAULT NULL,
  p_not_system_ids TEXT[] DEFAULT NULL,
  -- タグ（すべて持つ）／除外（いずれかを持つものを除く）
  p_tag_ids TEXT[] DEFAULT NULL,
  p_not_tag_ids TEXT[] DEFAULT NULL,
  -- シナリオ名（部分一致）／除外する語（いずれかを部分一致で含むものを除く）
  p_name TEXT DEFAULT NULL,
  p_not_names TEXT[] DEFAULT NULL,
  -- 作者（部分一致）／除外する作者（作者が未設定のシナリオは除外しない）
  p_author TEXT DEFAULT NULL,
  p_not_authors TEXT[] DEFAULT NULL,
  -- 人数・時間（分）の範囲。指定された範囲と重なるもの
  p_player_min INTEGER DEFAULT NULL,
  p_player_max INTEGER DEFAULT NULL,
  p_playtime_min_minutes INTEGER DEFAULT NULL,
  p_playtime_max_minutes INTEGER DEFAULT NULL,
  -- 個人の分類（fav / played / unplayed）／除外する分類
  p_category TEXT DEFAULT NULL,
  p_not_categories TEXT[] DEFAULT NULL
)
RETURNS SETOF public.scenarios
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH me AS (
    SELECT public.current_app_user_id() AS user_id
  )
  SELECT s.*
  FROM public.scenarios s, me
  WHERE
    -- 個人の分類を指定したのに未ログインなら何も返さない
    (
      (p_category IS NULL AND COALESCE(cardinality(p_not_categories), 0) = 0)
      OR me.user_id IS NOT NULL
    )
    -- システム
    AND (
      COALESCE(cardinality(p_system_ids), 0) = 0
      OR s.scenario_system_id = ANY (p_system_ids)
    )
    AND (
      COALESCE(cardinality(p_not_system_ids), 0) = 0
      OR NOT (s.scenario_system_id = ANY (p_not_system_ids))
    )
    -- タグ（すべて持つ）
    AND (
      COALESCE(cardinality(p_tag_ids), 0) = 0
      OR (
        SELECT count(DISTINCT st.tag_id)
        FROM public.scenario_tags st
        WHERE st.scenario_id = s.scenario_id
          AND st.tag_id = ANY (p_tag_ids)
      ) = (SELECT count(DISTINCT t) FROM unnest(p_tag_ids) AS t)
    )
    -- タグの除外
    AND NOT EXISTS (
      SELECT 1
      FROM public.scenario_tags st
      WHERE st.scenario_id = s.scenario_id
        AND st.tag_id = ANY (COALESCE(p_not_tag_ids, ARRAY[]::TEXT[]))
    )
    -- シナリオ名
    AND (
      p_name IS NULL
      OR btrim(p_name) = ''
      OR s.name ILIKE '%' || public.escape_like_pattern(btrim(p_name)) || '%' ESCAPE '\'
    )
    AND NOT EXISTS (
      SELECT 1
      FROM unnest(COALESCE(p_not_names, ARRAY[]::TEXT[])) AS n
      WHERE btrim(n) <> ''
        AND s.name ILIKE '%' || public.escape_like_pattern(btrim(n)) || '%' ESCAPE '\'
    )
    -- 作者
    AND (
      p_author IS NULL
      OR btrim(p_author) = ''
      OR s.author ILIKE '%' || public.escape_like_pattern(btrim(p_author)) || '%' ESCAPE '\'
    )
    AND (
      s.author IS NULL
      OR NOT EXISTS (
        SELECT 1
        FROM unnest(COALESCE(p_not_authors, ARRAY[]::TEXT[])) AS a
        WHERE btrim(a) <> ''
          AND s.author ILIKE '%' || public.escape_like_pattern(btrim(a)) || '%' ESCAPE '\'
      )
    )
    -- 人数（範囲が重なるもの。未設定の値は従来どおり一致しない）
    AND (p_player_max IS NULL OR s.min_player <= p_player_max)
    AND (p_player_min IS NULL OR s.max_player >= p_player_min)
    -- 時間（分）
    AND (p_playtime_max_minutes IS NULL OR s.min_playtime <= p_playtime_max_minutes)
    AND (p_playtime_min_minutes IS NULL OR s.max_playtime >= p_playtime_min_minutes)
    -- 個人の分類
    AND (
      p_category IS NULL
      OR (
        p_category = 'fav'
        AND EXISTS (
          SELECT 1 FROM public.user_scenario_preferences p
          WHERE p.user_id = me.user_id AND p.scenario_id = s.scenario_id AND p.is_like
        )
      )
      OR (
        p_category = 'played'
        AND EXISTS (
          SELECT 1 FROM public.user_scenario_preferences p
          WHERE p.user_id = me.user_id AND p.scenario_id = s.scenario_id AND p.is_played
        )
      )
      OR (
        p_category = 'unplayed'
        AND NOT EXISTS (
          SELECT 1 FROM public.user_scenario_preferences p
          WHERE p.user_id = me.user_id AND p.scenario_id = s.scenario_id AND p.is_played
        )
      )
    )
    -- 個人の分類の除外
    AND NOT (
      'fav' = ANY (COALESCE(p_not_categories, ARRAY[]::TEXT[]))
      AND EXISTS (
        SELECT 1 FROM public.user_scenario_preferences p
        WHERE p.user_id = me.user_id AND p.scenario_id = s.scenario_id AND p.is_like
      )
    )
    AND NOT (
      'played' = ANY (COALESCE(p_not_categories, ARRAY[]::TEXT[]))
      AND EXISTS (
        SELECT 1 FROM public.user_scenario_preferences p
        WHERE p.user_id = me.user_id AND p.scenario_id = s.scenario_id AND p.is_played
      )
    )
    AND NOT (
      'unplayed' = ANY (COALESCE(p_not_categories, ARRAY[]::TEXT[]))
      AND NOT EXISTS (
        SELECT 1 FROM public.user_scenario_preferences p
        WHERE p.user_id = me.user_id AND p.scenario_id = s.scenario_id AND p.is_played
      )
    );
$$;

COMMENT ON FUNCTION public.search_scenarios IS
  'シナリオ検索の絞り込み。SETOF scenarios を返すので、呼び出し側で select（埋め込み）・order・range・count を続けて使う。個人の分類は current_app_user_id() で呼び出し元に限る。';
