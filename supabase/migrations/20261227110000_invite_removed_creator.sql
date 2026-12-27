-- GM に外された作成者は、GM がいる間は主催者でないので、募集へ招待できるようにする
-- （sessions.invite.status・sessions.decision.participation-managers-equal）。
-- 招待を届けない主催者の確かめ方だけを変える。ほかは今までと同じ
CREATE OR REPLACE FUNCTION public.invite_to_session(p_session_id text, p_user_ids text[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id text := public.current_app_user_id();
  v_session record;
  v_invited integer;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to invite users to this session'
      USING ERRCODE = '42501';
  END IF;

  IF cardinality(p_user_ids) > 50 THEN
    RAISE EXCEPTION 'Too many users to invite at once'
      USING ERRCODE = '22023';
  END IF;

  -- 確かめてから終わるまでの間に、セッションの状態・公開範囲・主催者が変わらないようにする
  SELECT session_phase, visibility INTO v_session
  FROM public.game_sessions
  WHERE game_session_id = p_session_id
  FOR SHARE;

  -- 待っている間に GM が交代していることがあるので、行を押さえてからもう一度確かめる
  IF NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to invite users to this session'
      USING ERRCODE = '42501';
  END IF;

  IF v_session.session_phase <> 'RECRUITING' OR v_session.visibility <> 'LINK_ONLY' THEN
    RAISE EXCEPTION 'Session does not accept invitations'
      USING ERRCODE = 'PT409';
  END IF;

  -- 主催者と、申請中か確定の参加者には届けない
  INSERT INTO public.notifications (recipient_id, actor_id, type, session_id)
  SELECT u.user_id, v_actor_id, 'SESSION_INVITED', p_session_id
  FROM public.users u
  JOIN public.game_sessions gs ON gs.game_session_id = p_session_id
  WHERE u.user_id = ANY (p_user_ids)
    AND u.user_id <> ALL (gs.manager_ids)
    AND NOT EXISTS (
      SELECT 1
      FROM public.session_participants sp
      WHERE sp.session_id = p_session_id
        AND sp.user_id = u.user_id
        AND sp.participant_status IN ('PENDING', 'CONFIRMED')
    )
  ORDER BY u.user_id
  ON CONFLICT (session_id, recipient_id) WHERE type = 'SESSION_INVITED' DO NOTHING;
  GET DIAGNOSTICS v_invited = ROW_COUNT;

  RETURN v_invited;
END;
$$;
