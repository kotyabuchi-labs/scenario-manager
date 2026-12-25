-- 登録したシナリオを直す（Issue #18）。

-- シナリオの全項目とタグを置き換え、変更前の表紙の画像の URL を返す。
-- 1回の呼び出しが1つのトランザクションなので、途中で失敗するとシナリオもタグも元のままになる。
-- p_keeps_image が true なら、表紙の画像は今の値のままにする（画面を開いたあとに差し替えられた画像を、前の画像に戻さないため）。
-- 登録者か運営でなければ 42501、シナリオが無ければ P0002 で拒否する。
CREATE FUNCTION public.update_scenario(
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
    updated_at = now() AT TIME ZONE 'UTC'
  WHERE scenario_id = p_scenario_id;

  DELETE FROM public.scenario_tags WHERE scenario_id = p_scenario_id;
  INSERT INTO public.scenario_tags (scenario_id, tag_id)
  SELECT p_scenario_id, t.tag_id
  FROM unnest(p_tag_ids) AS t(tag_id);

  RETURN v_previous_image_url;
END;
$$;

REVOKE ALL ON FUNCTION public.update_scenario(
  text, text, text, public.handout_type, text, text,
  integer, integer, integer, integer, text, text, text[], boolean
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_scenario(
  text, text, text, public.handout_type, text, text,
  integer, integer, integer, integer, text, text, text[], boolean
) TO authenticated;
