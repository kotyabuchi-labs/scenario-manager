-- 退会: users を参照する表の扱い、途中の失敗、同じアカウントでの登録し直し
BEGIN;
\ir helpers/actors.psql
SELECT plan(14);

-- users を参照する表を足したら、退会で「消す・残す・移す・外す」のどれにするかを決め、withdraw_current_user と一緒に直す
SELECT results_eq(
  $$ SELECT format('%s.%s', con.conrelid::regclass, att.attname) COLLATE "C"
     FROM pg_constraint con
     JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY (con.conkey)
     WHERE con.contype = 'f' AND con.confrelid = 'public.users'::regclass
     ORDER BY 1 $$,
  $$ SELECT reference COLLATE "C" FROM (VALUES
      ('discord_channel_templates.owner_user_id', '消す'),
      ('feedback_comments.user_id', '残す'),
      ('feedback_deletions.author_id', '残す'),
      ('feedback_deletions.deleted_by', '残す'),
      ('feedback_status_history.changed_by', '残す'),
      ('feedback_votes.user_id', '消す'),
      ('feedbacks.user_id', '残す'),
      ('game_schedule_time_blocks.created_by', '残す'),
      ('game_sessions.created_by_id', '終わっていなければ、残った主催者に移す'),
      ('game_sessions.keeper_id', '終わっていなければ外す'),
      ('game_sessions.organizer_id', '残す'),
      ('notification_opt_outs.user_id', '消す'),
      ('notifications.actor_id', '残す'),
      ('notifications.recipient_id', '消す'),
      ('push_deliveries.user_id', '消す'),
      ('push_subscriptions.user_id', '消す'),
      ('scenarios.created_by_id', '残す'),
      ('session_availability_time_blocks.user_id', '終わっていなければ消す'),
      ('session_participants.user_id', '終わっていなければ外す。申請は消す'),
      ('user_follows.followee_id', '消す'),
      ('user_follows.follower_id', '消す'),
      ('user_reviews.user_id', '残す'),
      ('user_scenario_preferences.user_id', '消す'),
      ('video_links.created_by_id', '残す')
    ) AS handled (reference, handling) ORDER BY 1 $$,
  'users を参照する列は、どれも退会での扱いを決めてある'
);

CREATE FUNCTION pg_temp.add_account(p_user_id text, p_provider text, p_provider_id text) RETURNS void
LANGUAGE sql AS $$
  INSERT INTO auth.users (id, aud, role) VALUES (pg_temp.auth_id_of(p_user_id), 'authenticated', 'authenticated')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO auth.identities (user_id, provider, provider_id, identity_data)
  VALUES (pg_temp.auth_id_of(p_user_id), p_provider, p_provider_id, jsonb_build_object('sub', p_provider_id))
$$;
CREATE FUNCTION pg_temp.register_sql(p_user_id text, p_user_name text) RETURNS text
LANGUAGE sql AS $$
  SELECT format('SELECT register_current_user(%L, %L, %L, true)', p_user_id, p_user_name, '名前')
$$;
CREATE FUNCTION pg_temp.withdraw_sql(p_withdrawal_id text) RETURNS text
LANGUAGE sql AS $$ SELECT format('SELECT withdraw_current_user(%L, %L)', p_withdrawal_id, '{}') $$;

SELECT pg_temp.add_account('t_discord', 'discord', 'd-1');
SELECT pg_temp.add_account('t_discord', 'google', 'g-1');
SELECT pg_temp.error_as('t_discord', pg_temp.register_sql('t_discord', 't_name'));
SELECT pg_temp.add_users('t_friend');
INSERT INTO public.user_follows (follower_id, followee_id) VALUES ('t_discord', 't_friend');
INSERT INTO public.discord_guilds (guild_id, configured_by_discord_id)
VALUES ('t_guild', 'd-1'), ('t_other_guild', 'd-2');
SELECT is(
  (SELECT discord_account_id FROM public.users WHERE user_id = 't_discord'),
  'd-1', '準備: Discord のアカウントで登録してある'
);

-- 最後の、ログインの記録の削除だけが失敗したとき
CREATE FUNCTION pg_temp.refuse() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '失敗' USING ERRCODE = 'P0001'; END $$;
CREATE TRIGGER t_refuse BEFORE DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION pg_temp.refuse();
SELECT is(
  pg_temp.error_as('t_discord', pg_temp.withdraw_sql('t_receipt')), 'P0001', '最後の削除の失敗は、退会の失敗になる'
);
SELECT is(
  (SELECT concat_ws('/', user_name, discord_account_id, withdrawn_at IS NULL) FROM public.users WHERE user_id = 't_discord'),
  't_name/d-1/t', '利用者の行は前のまま'
);
SELECT is(
  (SELECT count(*)::integer FROM public.user_follows WHERE follower_id = 't_discord'), 1, '先に消した記録も元に戻る'
);
DROP TRIGGER t_refuse ON auth.users;

SELECT is(pg_temp.error_as('t_discord', pg_temp.withdraw_sql('t_receipt')), NULL, '退会できる');
SELECT is(
  (SELECT count(*)::integer FROM auth.identities WHERE user_id = pg_temp.auth_id_of('t_discord')),
  0, 'Discord と Google のつながりも消える'
);
SELECT results_eq(
  $$ SELECT guild_id::text, configured_by_discord_id::text FROM public.discord_guilds WHERE guild_id LIKE 't\_%' ORDER BY 1 $$,
  $$ VALUES ('t_guild', ''), ('t_other_guild', 'd-2') $$,
  'サーバーの設定から、退会した人の番号だけが消える'
);
SELECT is(
  pg_temp.error_as('t_discord', pg_temp.register_sql('t_late', 't_late')),
  '42501', '残ったトークンでは登録できない'
);

-- 同じ Discord・Google でログインし直すと、認証の番号は新しくなる
SELECT pg_temp.add_account('t_again', 'discord', 'd-1');
SELECT pg_temp.add_account('t_again_google', 'google', 'g-1');
SELECT is(
  pg_temp.error_as('t_again', pg_temp.register_sql('t_again', 't_name')),
  NULL, '同じ Discord で、前と同じユーザーIDのまま登録し直せる'
);
SELECT is(
  (SELECT discord_account_id FROM public.users WHERE user_id = 't_again'), 'd-1', 'Discord の番号は新しい利用者に付く'
);
SELECT is(
  pg_temp.error_as('t_again_google', pg_temp.register_sql('t_again_google', 't_google_name')),
  NULL, '同じ Google でも登録し直せる'
);
SELECT is(
  (SELECT count(*)::integer FROM public.user_follows WHERE follower_id LIKE 't\_again%'), 0, '前のフォローは戻らない'
);
SELECT is(
  (SELECT concat_ws('/', nickname, discord_account_id, withdrawal_id) FROM public.users WHERE user_id = 't_discord'),
  '退会した利用者/t_receipt', '前の利用者は退会したまま'
);

SELECT * FROM finish();
ROLLBACK;
