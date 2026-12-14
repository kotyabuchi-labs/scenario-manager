-- ============================================================
-- 0025: search_scenarios を未ログイン（anon）でも呼べるようにする
-- ============================================================
-- 0024 の search_scenarios は SECURITY INVOKER で、CTE の中で毎回
-- public.current_app_user_id() を呼んでいた。この関数の EXECUTE 権限は
-- authenticated と service_role にしかない（0011）ため、未ログインで呼ぶと
-- 分類を指定しない普通の検索まで "permission denied for function current_app_user_id" で失敗した。
--
-- 未ログイン（auth.uid() が NULL）のときは current_app_user_id() を呼ばず、利用者を NULL とする。
-- CASE は条件が偽の分岐を評価しないので、anon からは current_app_user_id() が呼ばれない。
-- anon に current_app_user_id() の実行権限は付けない（SECURITY DEFINER 関数を匿名に開かないため）。
-- 本文の絞り込み条件は 0024 と同じ。
-- ============================================================

CREATE OR REPLACE FUNCTION public.search_scenarios(
  p_system_ids TEXT[] DEFAULT NULL,
  p_not_system_ids TEXT[] DEFAULT NULL,
  p_tag_ids TEXT[] DEFAULT NULL,
  p_not_tag_ids TEXT[] DEFAULT NULL,
  p_name TEXT DEFAULT NULL,
  p_not_names TEXT[] DEFAULT NULL,
  p_author TEXT DEFAULT NULL,
  p_not_authors TEXT[] DEFAULT NULL,
  p_player_min INTEGER DEFAULT NULL,
  p_player_max INTEGER DEFAULT NULL,
  p_playtime_min_minutes INTEGER DEFAULT NULL,
  p_playtime_max_minutes INTEGER DEFAULT NULL,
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
    SELECT CASE
      WHEN auth.uid() IS NULL THEN NULL
      ELSE public.current_app_user_id()
    END AS user_id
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
