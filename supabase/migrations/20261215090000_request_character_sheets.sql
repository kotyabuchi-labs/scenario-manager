-- キャラシの登録を促す RPC（docs/plans/notifications.md の Batch 27）。
-- 依頼の通知にはきっかけになる行の変化が無いので、トリガーではなく、呼んだ人の権限を確かめるこの関数で作る
-- （requirements-notifications.md の create-in-db）。
--
-- 結果は文字列で返す。
--   SENT: 未登録の確定したプレイヤーそれぞれに依頼の通知を1件ずつ作った
--   ALREADY_REQUESTED_TODAY: 同じセッションで、日本時間の同じ日付に、もう依頼の通知を作っている（remind-once-per-day）
--   NO_PENDING_PLAYERS: 促す相手がいない。通知を作らず、その日の1回も使わない（remind-no-targets）
-- GM・作成者でなければ 42501 で拒否する（access.remind-gm-only）。
--
-- その日に送ったかどうかは、依頼の通知があるかで数える。送ると必ず1件以上できるので、別に記録を持たない。
-- 同じセッションで同時に呼ばれても1組しか作らないよう、確かめる前にセッションごとのロックを取る。
CREATE FUNCTION public.request_character_sheets(p_session_id text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id text := public.current_app_user_id();
  v_today date := (now() AT TIME ZONE 'Asia/Tokyo')::date;
  v_recipient_id text;
  v_sent integer := 0;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_session_manager(p_session_id) THEN
    RAISE EXCEPTION 'Not authorized to request character sheets for this session'
      USING ERRCODE = '42501';
  END IF;

  -- トランザクションの終わりで外れる。同じセッションの2つ目の呼び出しは、1つ目が確定するまで待つ
  PERFORM pg_advisory_xact_lock(
    hashtextextended('request_character_sheets:' || p_session_id, 0)
  );

  IF EXISTS (
    SELECT 1
    FROM public.notifications n
    WHERE n.session_id = p_session_id
      AND n.type = 'CHARACTER_SHEET_REQUESTED'
      AND (n.created_at AT TIME ZONE 'Asia/Tokyo')::date = v_today
  ) THEN
    RETURN 'ALREADY_REQUESTED_TODAY';
  END IF;

  -- 確定したプレイヤーのうち、キャラシが未登録の人。促した本人には作らない
  FOR v_recipient_id IN
    SELECT sp.user_id
    FROM public.session_participants sp
    WHERE sp.session_id = p_session_id
      AND sp.participant_type = 'PLAYER'
      AND sp.participant_status = 'CONFIRMED'
      AND coalesce(sp.character_sheet_url, '') = ''
      AND sp.user_id <> v_actor_id
  LOOP
    PERFORM public.create_notification(
      v_recipient_id, 'CHARACTER_SHEET_REQUESTED', p_session_id
    );
    v_sent := v_sent + 1;
  END LOOP;

  IF v_sent = 0 THEN
    RETURN 'NO_PENDING_PLAYERS';
  END IF;
  RETURN 'SENT';
END;
$$;

REVOKE ALL ON FUNCTION public.request_character_sheets(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_character_sheets(text) TO authenticated;
