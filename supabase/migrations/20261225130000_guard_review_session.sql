-- レビューを結び付けられるセッションを、投稿者が遊び終えた、そのシナリオのものに限る（Issue #17）。
-- 履歴の詳細から投稿したレビューに出る「GM」「PL」の役割を、投稿者が偽れないようにするため。
CREATE FUNCTION public.guard_review_session()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR NEW.session_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.game_sessions gs
    WHERE gs.game_session_id = NEW.session_id
      AND gs.scenario_id = NEW.scenario_id
      AND gs.session_phase = 'COMPLETED'::public.session_phase
      AND (
        gs.keeper_id = NEW.user_id
        OR EXISTS (
          SELECT 1
          FROM public.session_participants sp
          WHERE sp.session_id = gs.game_session_id
            AND sp.user_id = NEW.user_id
            AND sp.participant_status = 'CONFIRMED'::public.participant_status
            AND sp.participant_type <> 'SPECTATOR'::public.participant_type
        )
      )
  ) THEN
    RAISE EXCEPTION 'レビューを結び付けられるのは、GM か PL として遊び終えたセッションだけです'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_review_session() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_guard_review_session
  BEFORE INSERT OR UPDATE OF session_id, scenario_id, user_id ON public.user_reviews
  FOR EACH ROW EXECUTE FUNCTION public.guard_review_session();
