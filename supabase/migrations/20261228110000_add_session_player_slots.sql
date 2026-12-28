-- プレイヤーが担当する PC 番号（Issue #40、sessions.pc-numbers.*）。
-- 誰がどの番号かはほかのプレイヤーにとってネタバレになるので、進行役と本人だけが読める。
-- 書き込みは、全員分をまとめて確かめて保存する関数だけが行う。

CREATE TABLE public.session_player_slots (
  session_id varchar(26) NOT NULL,
  user_id varchar(26) NOT NULL,
  slot smallint NOT NULL,
  CONSTRAINT session_player_slots_pkey PRIMARY KEY (session_id, user_id),
  -- 参加者から外すと番号も空く
  CONSTRAINT session_player_slots_participant_fkey FOREIGN KEY (session_id, user_id)
    REFERENCES public.session_participants (session_id, user_id) ON DELETE CASCADE,
  CONSTRAINT session_player_slots_slot_check CHECK (slot BETWEEN 1 AND 8),
  CONSTRAINT session_player_slots_session_id_slot_key UNIQUE (session_id, slot)
);

COMMENT ON TABLE public.session_player_slots IS 'セッションのプレイヤーが担当する PC 番号。行が無いプレイヤーは未割り当て';

ALTER TABLE public.session_player_slots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.session_player_slots FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.session_player_slots TO authenticated;

-- 進行役は、主催者のうち、GM がいるのにプレイヤーか観戦者として参加している作成者を除いた人
-- （sessions.decision.pc-numbers-playing-creator）。GM がいなければ作成者が進行役になる。
CREATE FUNCTION public.is_session_master(p_session_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.game_sessions gs
    WHERE gs.game_session_id = p_session_id
      AND public.current_app_user_id() = ANY (gs.manager_ids)
      AND NOT (
        gs.created_by_id = public.current_app_user_id()
        AND cardinality(gs.manager_ids) > 1
        AND EXISTS (
          SELECT 1
          FROM public.session_participants sp
          WHERE sp.session_id = gs.game_session_id
            AND sp.user_id = gs.created_by_id
            AND sp.participant_type <> 'KEEPER'
            AND sp.participant_status = 'CONFIRMED'
        )
      )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_session_master(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_session_master(text) TO authenticated;

CREATE POLICY session_player_slots_select ON public.session_player_slots
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT public.current_app_user_id())
    OR public.is_session_master(session_id)
  );

-- 確定したプレイヤーでなくなったら番号を空ける。参加し直しても元の番号には戻さない
CREATE FUNCTION public.release_session_player_slot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.session_player_slots
  WHERE session_id = NEW.session_id
    AND user_id = NEW.user_id;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.release_session_player_slot() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_release_session_player_slot
  AFTER UPDATE OF participant_type, participant_status
  ON public.session_participants
  FOR EACH ROW
  WHEN (NEW.participant_type <> 'PLAYER' OR NEW.participant_status <> 'CONFIRMED')
  EXECUTE FUNCTION public.release_session_player_slot();

-- 番号を全員分まとめて保存する。入れ替えの途中で重なったり、片方だけ変わったりしないようにするため。
-- p_base は画面で見ていた番号、p_slots は保存する番号で、どちらも {利用者の ID: 番号}。未割り当ての人は含めない
CREATE FUNCTION public.save_session_player_slots(
  p_session_id text,
  p_base jsonb,
  p_slots jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session_phase public.session_phase;
  v_current jsonb;
BEGIN
  -- 同時の保存と、GM の交代が、確かめてから書き終えるまでの間に割り込まないようにする
  SELECT session_phase INTO v_session_phase
  FROM public.game_sessions
  WHERE game_session_id = p_session_id
  FOR NO KEY UPDATE;

  IF NOT public.is_session_master(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to assign player slots' USING ERRCODE = '42501';
  END IF;

  IF v_session_phase IN ('COMPLETED', 'CANCELLED') THEN
    RAISE EXCEPTION 'Player slots cannot be changed in the current phase'
      USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(jsonb_object_agg(user_id, slot), '{}'::jsonb) INTO v_current
  FROM public.session_player_slots
  WHERE session_id = p_session_id;

  IF v_current IS DISTINCT FROM p_base THEN
    RAISE EXCEPTION 'Saved from another screen' USING ERRCODE = 'PT409';
  END IF;

  -- 番号を持てるのは確定したプレイヤーだけ。確かめたあとに辞退されないよう、行を押さえる
  PERFORM 1
  FROM public.session_participants sp
  WHERE sp.session_id = p_session_id
    AND sp.user_id IN (SELECT jsonb_object_keys(p_slots))
  FOR SHARE;

  IF EXISTS (
    SELECT 1
    FROM jsonb_object_keys(p_slots) AS k (user_id)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.session_participants sp
      WHERE sp.session_id = p_session_id
        AND sp.user_id = k.user_id
        AND sp.participant_type = 'PLAYER'
        AND sp.participant_status = 'CONFIRMED'
    )
  ) THEN
    RAISE EXCEPTION 'Only confirmed players can have a slot' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.session_player_slots
  WHERE session_id = p_session_id;

  -- 範囲の外の番号と重なった番号は、表の制約が止める
  INSERT INTO public.session_player_slots (session_id, user_id, slot)
  SELECT p_session_id, s.key, s.value::smallint
  FROM jsonb_each_text(p_slots) AS s;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.save_session_player_slots(text, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_session_player_slots(text, jsonb, jsonb) TO authenticated;
