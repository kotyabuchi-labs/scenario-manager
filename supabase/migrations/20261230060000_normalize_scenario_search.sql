-- シナリオの検索で、ひらがなとカタカナ、全角と半角、英字の大文字と小文字を区別しない。
-- シナリオ名・作者と、検索の言葉の両方を同じ形にそろえてから比べる。
-- 画面でタグ・システムの名前を照合するときも同じ規則でそろえる
-- （src/app/(main)/scenarios/searchQuery.ts の normalizeName）。片方を変えたら、もう片方も変える。

-- 検索で比べる文字の表記をそろえる。
-- NFKC で全角の英数字を半角に、半角のカナを全角にし、小文字にしてから、ひらがなをカタカナにする
CREATE FUNCTION public.normalize_search_text(p_value TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT translate(
    lower(normalize(p_value, NFKC)),
    'ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろゎわゐゑをんゔゕゖゝゞ',
    'ァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロヮワヰヱヲンヴヵヶヽヾ'
  );
$$;

-- シナリオ名と作者の条件のほかは 20261225030000_search_scenarios_all_words.sql と同じ。
-- plan_cache_mode の理由は 20261223140000_search_scenarios_custom_plan.sql に書いた。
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
SET plan_cache_mode = 'force_custom_plan'
AS $$
DECLARE
  v_user_id TEXT := NULL;
  -- シナリオ名と作者に当てる LIKE のパターン。シナリオ名は、空白で区切った言葉ごとに作る。
  -- 記号は、表記をそろえた（全角の ％ が % になった）あとでエスケープする
  v_names TEXT[] := ARRAY(
    SELECT '%' || public.escape_like_pattern(public.normalize_search_text(w)) || '%'
    FROM regexp_split_to_table(p_name, '[\s\u3000]+') AS w
    WHERE w <> ''
  );
  v_not_names TEXT[] := ARRAY(
    SELECT '%' || public.escape_like_pattern(public.normalize_search_text(btrim(n))) || '%'
    FROM unnest(p_not_names) AS n
    WHERE btrim(n) <> ''
  );
  v_author TEXT :=
    '%' || public.escape_like_pattern(public.normalize_search_text(NULLIF(btrim(p_author), ''))) || '%';
  v_not_authors TEXT[] := ARRAY(
    SELECT '%' || public.escape_like_pattern(public.normalize_search_text(btrim(a))) || '%'
    FROM unnest(p_not_authors) AS a
    WHERE btrim(a) <> ''
  );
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
      -- シナリオ名（空白で区切った言葉をすべて含む）
      AND (
        cardinality(v_names) = 0
        OR public.normalize_search_text(s.name) LIKE ALL (v_names)
      )
      AND (
        cardinality(v_not_names) = 0
        OR NOT (public.normalize_search_text(s.name) LIKE ANY (v_not_names))
      )
      -- 作者
      AND (v_author IS NULL OR public.normalize_search_text(s.author) LIKE v_author)
      AND (
        s.author IS NULL
        OR cardinality(v_not_authors) = 0
        OR NOT (public.normalize_search_text(s.author) LIKE ANY (v_not_authors))
      )
      -- 人数（範囲が重なるもの。未設定の端は制限なしとして扱う）
      AND (p_player_max IS NULL OR s.min_player IS NULL OR s.min_player <= p_player_max)
      AND (p_player_min IS NULL OR s.max_player IS NULL OR s.max_player >= p_player_min)
      -- 時間（分）。人数と同じく未設定の端は制限なし
      AND (p_playtime_max_minutes IS NULL OR s.min_playtime IS NULL OR s.min_playtime <= p_playtime_max_minutes)
      AND (p_playtime_min_minutes IS NULL OR s.max_playtime IS NULL OR s.max_playtime >= p_playtime_min_minutes)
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
