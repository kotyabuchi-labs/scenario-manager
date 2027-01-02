-- 退会した行は誰からも読めず、個人情報を持てず、あとから行が増えない
BEGIN;
\ir helpers/actors.psql
SELECT plan(35);

SELECT pg_temp.add_users('t_gone', 't_stay', 't_manager');
INSERT INTO public.scenarios (scenario_id, name, author, scenario_system_id, created_by_id)
SELECT 't_scenario', 'シナリオ', '作者', system_id, 't_stay' FROM public.scenario_systems LIMIT 1;
INSERT INTO public.feedbacks (feedback_id, user_id, category, title, description)
VALUES ('t_feedback', 't_stay', 'BUG', '件名', '本文');
INSERT INTO public.game_sessions (game_session_id, session_name, created_by_id)
VALUES ('t_session', '卓', 't_manager'), ('t_pending', '申請した卓', 't_manager'),
  ('t_new', '新しい卓', 't_manager');
INSERT INTO public.session_participants (session_id, user_id, participant_status)
VALUES ('t_session', 't_gone', 'CONFIRMED'), ('t_pending', 't_gone', 'PENDING');

-- 半端に消えた行を残さない
SELECT throws_ok(
  $$ UPDATE public.users SET auth_user_id = NULL WHERE user_id = 't_gone' $$,
  '23514', NULL, '退会していない行から認証の番号は外せない'
);
SELECT throws_ok(
  $$ UPDATE public.users SET withdrawal_id = 't_receipt' WHERE user_id = 't_gone' $$,
  '23514', NULL, '退会していない行に受付番号は付けられない'
);
SELECT throws_ok(
  $$ UPDATE public.users SET withdrawn_at = now() WHERE user_id = 't_gone' $$,
  '23514', NULL, '個人情報を残したまま退会した行にはできない'
);
SELECT lives_ok(
  $$ UPDATE public.users SET
      user_name = 'f0000000000000000000000000000001', nickname = '退会した利用者', auth_user_id = NULL,
      lastlogin_at = NULL, withdrawn_at = now(), withdrawal_id = 't_receipt'
     WHERE user_id = 't_gone' $$,
  '個人情報を全部消せば、退会した行にできる'
);
SELECT throws_ok(
  format('UPDATE public.users SET %s WHERE user_id = %L', assignment, 't_gone'),
  '23514', NULL, '退会した行に個人情報は書けない: ' || assignment
) FROM (VALUES
  ($$user_name = 'original_name'$$),
  ($$nickname = '元の名前'$$),
  ($$bio = '自己紹介'$$),
  ($$favorite_scenarios = '好きなシナリオ'$$),
  ($$discord_account_id = '100'$$),
  ($$auth_user_id = pg_temp.auth_id_of('t_gone')$$),
  ($$lastlogin_at = now()$$),
  ($$discord_dm_enabled = true$$),
  ($$discord_dm_answered_at = now()$$),
  ($$role = 'MODERATOR'$$),
  ($$withdrawal_id = NULL$$)
) AS assignments (assignment);

-- 見え方
SELECT is(
  pg_temp.values_as(actor, $$ SELECT user_id FROM users WHERE user_id LIKE 't\_%' $$),
  ARRAY['t_manager', 't_stay'], actor || ' に見えるのは、退会していない利用者だけ'
) FROM (VALUES ('anon'), ('t_stay')) AS actors (actor);
SELECT is(
  pg_temp.error_as(actor, format('SELECT %I FROM users', name)),
  '42501', actor || ' は ' || name || ' を読めない'
) FROM (VALUES ('anon'), ('t_stay')) AS actors (actor), (VALUES ('withdrawn_at'), ('withdrawal_id')) AS columns (name);

-- 退会したあとに行を増やさない
-- 文まで見て、ほかの外部キーの違反と取り違えないようにする
SELECT throws_ok(statement, '23503', '退会した利用者の記録は作れません', label) FROM (VALUES
  ($$ INSERT INTO session_participants (session_id, user_id) VALUES ('t_new', 't_gone') $$, '参加を足せない'),
  ($$ UPDATE session_participants SET participant_status = 'CONFIRMED' WHERE session_id = 't_pending' $$, '申請を承認できない'),
  ($$ INSERT INTO game_sessions (game_session_id, session_name, created_by_id) VALUES ('t_mine', '卓', 't_gone') $$, 'セッションを作れない'),
  ($$ INSERT INTO session_availability_time_blocks (availability_time_block_id, session_id, user_id, start_at, end_at)
      VALUES ('t_block', 't_session', 't_gone', '2027-02-01 10:00+09', '2027-02-01 12:00+09') $$, 'スケジュールを足せない'),
  ($$ INSERT INTO user_follows (follower_id, followee_id) VALUES ('t_gone', 't_stay') $$, 'フォローを足せない'),
  ($$ INSERT INTO user_follows (follower_id, followee_id) VALUES ('t_stay', 't_gone') $$, 'フォローされない'),
  ($$ INSERT INTO user_scenario_preferences (scenario_id, user_id, is_played, is_watched, can_keeper, had_scenario, is_like)
      VALUES ('t_scenario', 't_gone', false, false, false, false, true) $$, 'お気に入りを足せない'),
  ($$ INSERT INTO feedback_votes (feedback_id, user_id) VALUES ('t_feedback', 't_gone') $$, '投票を足せない'),
  ($$ INSERT INTO notification_opt_outs (user_id, channel, kind) VALUES ('t_gone', 'WEB_PUSH', 'SESSION_DAY_BEFORE') $$, '通知の設定を足せない'),
  ($$ INSERT INTO discord_channel_templates (template_id, owner_user_id, name, channels) VALUES ('t_template', 't_gone', '型', '[]') $$, 'テンプレートを足せない'),
  ($$ INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ('t_gone', 'https://example.com', 'a', 'b') $$, '届け先を足せない')
) AS inserts (statement, label);

SELECT lives_ok(
  $$ INSERT INTO notifications (recipient_id, actor_id, type, session_id)
     VALUES ('t_gone', 't_manager', 'SESSION_CANCELLED', 't_session'), ('t_stay', 't_manager', 'SESSION_CANCELLED', 't_session') $$,
  '通知は、送る操作を失敗させない'
);
SELECT results_eq(
  $$ SELECT recipient_id::text FROM notifications WHERE session_id = 't_session' $$,
  ARRAY['t_stay'], '退会した人の通知だけが作られない'
);
SELECT lives_ok(
  $$ UPDATE session_participants SET participant_status = 'WITHDRAWN' WHERE session_id = 't_session' $$,
  '退会した人の参加は、あとから外せる'
);

SELECT * FROM finish();
ROLLBACK;
