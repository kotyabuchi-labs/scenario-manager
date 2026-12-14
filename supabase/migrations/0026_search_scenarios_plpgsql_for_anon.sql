-- ============================================================
-- 0026: search_scenarios を PL/pgSQL にして、未ログイン（anon）でも呼べるようにする
-- ============================================================
-- 0025 では SQL 関数のまま CASE で current_app_user_id() を避けたが、SQL 関数は
-- 実行前に本文で参照する関数すべての EXECUTE 権限を確かめるため、anon では
-- "permission denied for function current_app_user_id" のまま失敗した。
--
-- PL/pgSQL は文を実行するときに権限を確かめるので、ログインしているとき
-- （auth.uid() が NULL でないとき）だけ current_app_user_id() を呼ぶ。
-- 利用者の ID を求める処理は current_app_user_id() の1か所に保つ。
-- anon に current_app_user_id() の実行権限は付けない。
-- 絞り込み条件は 0024 と同じ（me.user_id を v_user_id に置き換えただけ）。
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
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id TEXT := NULL;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    v_user_id := public.current_app_user_id();
  END IF;

  RETURN QUERY
    SELECT s.*
    FROM public.scenarios s
    WHERE
      -- 個人の分類を指定したのに未ログインなら何も返さない
      (
        (p_category IS NULL AND COALESCE(cardinality(p_not_categories), 0) = 0)
        OR v_user_id IS NOT NULL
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
            WHERE p.user_id = v_user_id AND p.scenario_id = s.scenario_id AND p.is_like
          )
        )
        OR (
          p_category = 'played'
          AND EXISTS (
            SELECT 1 FROM public.user_scenario_preferences p
            WHERE p.user_id = v_user_id AND p.scenario_id = s.scenario_id AND p.is_played
          )
        )
        OR (
          p_category = 'unplayed'
          AND NOT EXISTS (
            SELECT 1 FROM public.user_scenario_preferences p
            WHERE p.user_id = v_user_id AND p.scenario_id = s.scenario_id AND p.is_played
          )
        )
      )
      -- 個人の分類の除外
      AND NOT (
        'fav' = ANY (COALESCE(p_not_categories, ARRAY[]::TEXT[]))
        AND EXISTS (
          SELECT 1 FROM public.user_scenario_preferences p
          WHERE p.user_id = v_user_id AND p.scenario_id = s.scenario_id AND p.is_like
        )
      )
      AND NOT (
        'played' = ANY (COALESCE(p_not_categories, ARRAY[]::TEXT[]))
        AND EXISTS (
          SELECT 1 FROM public.user_scenario_preferences p
          WHERE p.user_id = v_user_id AND p.scenario_id = s.scenario_id AND p.is_played
        )
      )
      AND NOT (
        'unplayed' = ANY (COALESCE(p_not_categories, ARRAY[]::TEXT[]))
        AND NOT EXISTS (
          SELECT 1 FROM public.user_scenario_preferences p
          WHERE p.user_id = v_user_id AND p.scenario_id = s.scenario_id AND p.is_played
        )
      );
END;
$$;
