-- 利用者が自分のアカウントを消せるようにする（Issue #328）。
--
-- レビューや終わったセッションの記録は「退会した利用者」として残し、個人情報とログインの記録を消す。
-- 退会すると主催者がいなくなる終わっていないセッションは中止にし、ほかに主催者がいるセッションからは外れる。

-- 退会の確認に出す、関わっている終わっていないセッション。will_cancel は、ほかに主催者がいないので中止になるもの
CREATE FUNCTION public.get_withdrawal_sessions()
RETURNS TABLE (
  session_id text,
  session_name text,
  start_at timestamptz,
  will_cancel boolean,
  is_host boolean,
  participant_type public.participant_type,
  is_pending boolean,
  confirmed_count integer,
  pending_count integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    gs.game_session_id::text,
    gs.session_name,
    schedule.start_at,
    gs.manager_ids = ARRAY[me.user_id],
    gs.created_by_id = me.user_id,
    own.participant_type,
    coalesce(own.participant_status = 'PENDING', false),
    others.confirmed_count,
    -- ほかの人の申請は主催者にしか見えない
    CASE WHEN me.user_id = ANY (gs.manager_ids) THEN others.pending_count ELSE 0 END
  FROM (SELECT public.current_app_user_id() AS user_id) me
  JOIN public.game_sessions gs
    ON gs.session_phase IN ('RECRUITING', 'PREPARATION', 'IN_PROGRESS')
  LEFT JOIN public.session_participants own
    ON own.session_id = gs.game_session_id
    AND own.user_id = me.user_id
    AND own.participant_status IN ('CONFIRMED', 'PENDING')
  CROSS JOIN LATERAL (
    SELECT
      (count(*) FILTER (WHERE sp.participant_status = 'CONFIRMED'))::integer AS confirmed_count,
      (count(*) FILTER (WHERE sp.participant_status = 'PENDING'))::integer AS pending_count
    FROM public.session_participants sp
    WHERE sp.session_id = gs.game_session_id AND sp.user_id <> me.user_id
  ) others
  CROSS JOIN LATERAL (
    -- 確定した枠を優先し、無ければ日程の要約（src/lib/sessionSchedule.ts と同じ）
    SELECT coalesce(
      (
        SELECT min(b.start_at)
        FROM public.game_schedule_time_blocks b
        WHERE b.session_id = gs.game_session_id AND gs.schedule_phase = 'CONFIRMED'
      ),
      gs.schedule_date
    ) AS start_at
  ) schedule
  WHERE me.user_id IS NOT NULL
    AND (own.user_id IS NOT NULL OR me.user_id = ANY (gs.manager_ids))
  ORDER BY schedule.start_at NULLS LAST, gs.game_session_id;
$$;

REVOKE ALL ON FUNCTION public.get_withdrawal_sessions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_withdrawal_sessions() TO authenticated;

-- 退会する。p_cancelled_session_ids は、確認で見せた「中止になるセッション」。
-- 見せていないセッションが中止になるときは、何も変えずに PT409 で断る。
-- 消した利用者の番号を返す（画像を消すのに使う）
CREATE FUNCTION public.withdraw_current_user(
  p_withdrawal_id text,
  p_cancelled_session_ids text[]
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_user_id uuid := auth.uid();
  v_user_id text;
  v_discord_account_id text;
  v_locked_ids text[];
  v_cancel_ids text[];
  v_leave_ids text[];
  v_session_id text;
BEGIN
  IF v_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  -- 主催者どうしの同時の退会を1件ずつにする。あとの1人は、自分だけになった状態を見る
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('withdraw_current_user', 0)
  );
  PERFORM 1 FROM auth.users WHERE id = v_auth_user_id FOR UPDATE;
  v_user_id := public.current_app_user_id();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not registered' USING ERRCODE = '42501';
  END IF;

  -- 辞退・承認と同じ「参加の行 → セッション」の順に押さえる。最後に利用者の行を押さえると、
  -- 本人の参加と通知はもう増えない
  SELECT coalesce(array_agg(gs.game_session_id::text), '{}')
  INTO v_locked_ids
  FROM public.game_sessions gs
  WHERE gs.session_phase IN ('RECRUITING', 'PREPARATION', 'IN_PROGRESS')
    AND (
      gs.created_by_id = v_user_id
      OR v_user_id = ANY (gs.manager_ids)
      OR EXISTS (
        SELECT 1
        FROM public.session_participants sp
        WHERE sp.session_id = gs.game_session_id AND sp.user_id = v_user_id
      )
    );
  PERFORM 1
  FROM public.session_participants
  WHERE user_id = v_user_id AND session_id = ANY (v_locked_ids)
  ORDER BY session_id
  FOR UPDATE;
  PERFORM 1
  FROM public.game_sessions
  WHERE game_session_id = ANY (v_locked_ids)
  ORDER BY game_session_id
  FOR NO KEY UPDATE;
  -- 集めてから押さえるまでに終わったセッションは、記録としてそのまま残す
  SELECT coalesce(array_agg(game_session_id::text), '{}')
  INTO v_locked_ids
  FROM public.game_sessions
  WHERE game_session_id = ANY (v_locked_ids)
    AND session_phase IN ('RECRUITING', 'PREPARATION', 'IN_PROGRESS');
  SELECT discord_account_id
  INTO v_discord_account_id
  FROM public.users
  WHERE user_id = v_user_id
  FOR UPDATE;

  SELECT
    coalesce(array_agg(s.session_id) FILTER (WHERE s.will_cancel), '{}'),
    coalesce(array_agg(s.session_id) FILTER (WHERE NOT s.will_cancel), '{}')
  INTO v_cancel_ids, v_leave_ids
  FROM public.get_withdrawal_sessions() s;

  -- 押さえるまでの間に増えたセッションがあれば、確認からやり直してもらう
  IF NOT v_cancel_ids <@ coalesce(p_cancelled_session_ids, '{}')
    OR NOT (v_cancel_ids || v_leave_ids) <@ v_locked_ids THEN
    RAISE EXCEPTION 'Sessions to cancel have changed' USING ERRCODE = 'PT409';
  END IF;

  DELETE FROM public.session_availability_time_blocks
  WHERE user_id = v_user_id AND session_id = ANY (v_locked_ids);

  UPDATE public.game_sessions
  SET session_phase = 'CANCELLED'
  WHERE game_session_id = ANY (v_cancel_ids);

  -- 参加せずに主催していたセッションには、辞退の通知を作るきっかけになる参加の行が無い
  FOR v_session_id IN
    SELECT gs.game_session_id
    FROM public.game_sessions gs
    WHERE gs.game_session_id = ANY (v_leave_ids)
      AND v_user_id = ANY (gs.manager_ids)
      AND NOT EXISTS (
        SELECT 1
        FROM public.session_participants sp
        WHERE sp.session_id = gs.game_session_id
          AND sp.user_id = v_user_id
          AND sp.participant_status = 'CONFIRMED'
      )
  LOOP
    PERFORM public.notify_session_managers(v_session_id, 'PARTICIPANT_WITHDRAWN');
  END LOOP;

  -- 席・次の GM・主催者・通知は、ふつうの辞退と同じトリガーが直す
  UPDATE public.session_participants
  SET participant_status = 'WITHDRAWN'
  WHERE user_id = v_user_id
    AND session_id = ANY (v_leave_ids)
    AND participant_status = 'CONFIRMED';

  -- 作成者のままにすると、あとで GM が抜けたときに、退会した人だけが主催者に戻る
  UPDATE public.game_sessions gs
  SET
    created_by_id = (
      SELECT m.user_id
      FROM unnest(gs.manager_ids) WITH ORDINALITY AS m (user_id, position)
      WHERE m.user_id <> v_user_id
      ORDER BY m.position
      LIMIT 1
    ),
    creator_removed_at = NULL
  WHERE gs.created_by_id = v_user_id
    AND gs.game_session_id = ANY (v_locked_ids)
    AND gs.game_session_id <> ALL (v_cancel_ids);

  DELETE FROM public.session_participants
  WHERE user_id = v_user_id AND participant_status = 'PENDING';
  UPDATE public.session_participants
  SET application_message = NULL, withdrawal_reason = NULL, character_sheet_url = NULL
  WHERE user_id = v_user_id
    AND num_nonnulls(application_message, withdrawal_reason, character_sheet_url) > 0;

  DELETE FROM public.feedback_votes WHERE user_id = v_user_id;
  DELETE FROM public.user_follows WHERE v_user_id IN (follower_id, followee_id);
  DELETE FROM public.user_scenario_preferences WHERE user_id = v_user_id;
  DELETE FROM public.push_deliveries WHERE user_id = v_user_id;
  DELETE FROM public.push_subscriptions WHERE user_id = v_user_id;
  DELETE FROM public.notification_opt_outs WHERE user_id = v_user_id;
  DELETE FROM public.notifications WHERE recipient_id = v_user_id;
  DELETE FROM public.discord_channel_templates WHERE owner_user_id = v_user_id;
  UPDATE public.discord_guilds
  SET configured_by_discord_id = ''
  WHERE configured_by_discord_id = v_discord_account_id;

  UPDATE public.users
  SET
    user_name = replace(gen_random_uuid()::text, '-', ''),
    nickname = '退会した利用者',
    bio = NULL,
    image = NULL,
    favorite_scenarios = NULL,
    role = 'MEMBER',
    lastlogin_at = NULL,
    auth_user_id = NULL,
    discord_account_id = NULL,
    discord_dm_enabled = false,
    discord_dm_answered_at = NULL,
    withdrawn_at = now(),
    withdrawal_id = p_withdrawal_id
  WHERE user_id = v_user_id;

  DELETE FROM auth.users WHERE id = v_auth_user_id;

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.withdraw_current_user(text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.withdraw_current_user(text, text[]) TO authenticated;

-- 応答が届かなかった退会が済んでいれば、利用者の番号を返す。退会が済むとログインが無いので、
-- 本人のブラウザーだけが知る受付番号で探す
CREATE FUNCTION public.find_withdrawal(p_withdrawal_id text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT user_id FROM public.users WHERE withdrawal_id = p_withdrawal_id;
$$;

REVOKE ALL ON FUNCTION public.find_withdrawal(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_withdrawal(text) TO anon, authenticated;
