-- 主催者だけ・主催者と本人だけに見せる列と、申請中の参加の行を、DB でも読めなくする（Issue #144）。
--
-- 値は get_session_manager_notes・get_session_participant_private_fields から読む。
-- 列を直接読むアプリが動いている間に適用すると、その画面が開けなくなる。

REVOKE SELECT ON public.game_sessions FROM anon, authenticated;
GRANT SELECT (
  game_session_id, scenario_id, session_phase, keeper_id, created_at, updated_at,
  session_name, session_description, scheduled_at, recruited_player_count, tools,
  is_beginner_friendly, visibility, completed_at, created_by_id,
  max_participant_count, remaining_seat_count, schedule_date, schedule_phase,
  schedule_confirmed_at, rescheduled_at, organizer_id
) ON public.game_sessions TO anon, authenticated;

REVOKE SELECT ON public.session_participants FROM anon, authenticated;
GRANT SELECT (
  session_id, user_id, participant_type, participant_status, created_at, updated_at,
  applied_at, approved_at, has_character_sheet
) ON public.session_participants TO anon, authenticated;

-- 申請中の行は、主催者と本人にだけ見せる
DROP POLICY session_participants_select ON public.session_participants;

CREATE POLICY session_participants_select_anon ON public.session_participants
  FOR SELECT TO anon
  USING (
    participant_status <> 'PENDING'::public.participant_status
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
    )
  );

CREATE POLICY session_participants_select_authenticated ON public.session_participants
  FOR SELECT TO authenticated
  USING (
    (
      participant_status <> 'PENDING'::public.participant_status
      OR user_id = (SELECT public.current_app_user_id())
      OR public.is_session_manager(session_id)
    )
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.game_session_id = session_participants.session_id
    )
  );
