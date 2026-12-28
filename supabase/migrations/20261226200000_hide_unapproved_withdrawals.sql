-- 承認される前に取り下げた参加の行も、申請中の行と同じく、主催者と本人にだけ見せる。
--
-- 確定したあとの辞退かどうかは、最後に申請した日時より後に承認されたかで見分ける。
-- 申請し直しても前の承認日時は残るので、承認日時があるかどうかだけでは見分けられない。

ALTER POLICY session_participants_select_anon ON public.session_participants
  USING (
    (
      participant_status = 'CONFIRMED'::public.participant_status
      OR (
        participant_status = 'WITHDRAWN'::public.participant_status
        AND approved_at >= applied_at
      )
    )
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
    )
  );

ALTER POLICY session_participants_select_authenticated ON public.session_participants
  USING (
    (
      participant_status = 'CONFIRMED'::public.participant_status
      OR (
        participant_status = 'WITHDRAWN'::public.participant_status
        AND approved_at >= applied_at
      )
      OR user_id = (SELECT public.current_app_user_id())
      OR public.is_session_manager(session_id)
    )
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
    )
  );
