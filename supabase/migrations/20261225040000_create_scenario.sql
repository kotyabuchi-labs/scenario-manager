-- シナリオとタグをまとめて保存し（Issue #165）、登録の回数の上限を DB で守る（Issue #167）。

-- 上限を数えるときに、表全体を読まないようにする
CREATE INDEX scenarios_creator_created_idx
  ON public.scenarios (created_by_id, created_at);

-- 同じ利用者の登録は1つずつ数える。ロックはトランザクションの終わりで外れる。
-- PT429 は PostgREST が HTTP 429 で返し、アプリが上限の文言に替える。
CREATE FUNCTION public.limit_scenario_creation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  -- 数える基準になる日時なので、接続の設定によらず UTC で記録する
  NEW.created_at := now() AT TIME ZONE 'UTC';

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
      AND s.created_at >= (now() AT TIME ZONE 'UTC') - interval '1 hour'
  ) >= 5 THEN
    RAISE EXCEPTION '1時間の登録の上限に達しました' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.limit_scenario_creation() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_limit_scenario_creation
  BEFORE INSERT ON public.scenarios
  FOR EACH ROW EXECUTE FUNCTION public.limit_scenario_creation();

CREATE FUNCTION public.create_scenario(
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
  p_tag_ids text[] DEFAULT '{}'
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.scenarios (
    scenario_id, name, scenario_system_id, handout_type, author, description,
    min_player, max_player, min_playtime, max_playtime,
    scenario_image_url, distribute_url, created_by_id
  ) VALUES (
    p_scenario_id, p_name, p_scenario_system_id, p_handout_type, p_author, p_description,
    p_min_player, p_max_player, p_min_playtime, p_max_playtime,
    p_scenario_image_url, p_distribute_url, public.current_app_user_id()
  );

  INSERT INTO public.scenario_tags (scenario_id, tag_id)
  SELECT p_scenario_id, t.tag_id
  FROM unnest(p_tag_ids) AS t(tag_id);
END;
$$;

REVOKE ALL ON FUNCTION public.create_scenario(
  text, text, text, public.handout_type, text, text,
  integer, integer, integer, integer, text, text, text[]
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_scenario(
  text, text, text, public.handout_type, text, text,
  integer, integer, integer, integer, text, text, text[]
) TO authenticated;
