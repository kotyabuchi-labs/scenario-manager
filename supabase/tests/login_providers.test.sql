-- ログイン方法の連携: Discord の番号は本人の identity からだけ決まり、登録前の認証の記録は本人だけが消せる
BEGIN;
\ir helpers/actors.psql
SELECT plan(28);

CREATE FUNCTION pg_temp.add_account(p_user_id text, p_provider text, p_provider_id text) RETURNS void
LANGUAGE sql AS $$
  INSERT INTO auth.users (id, aud, role) VALUES (pg_temp.auth_id_of(p_user_id), 'authenticated', 'authenticated')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO auth.identities (user_id, provider, provider_id, identity_data)
  VALUES (pg_temp.auth_id_of(p_user_id), p_provider, p_provider_id, jsonb_build_object('sub', p_provider_id))
$$;
CREATE FUNCTION pg_temp.register_sql(p_user_id text, p_dm text) RETURNS text
LANGUAGE sql AS $$
  SELECT format('SELECT register_current_user(%L, %L, %L, %s)', p_user_id, p_user_id, p_user_id, p_dm)
$$;
CREATE FUNCTION pg_temp.saved(p_user_id text) RETURNS text
LANGUAGE sql AS $$
  SELECT concat_ws('/', coalesce(discord_account_id, 'なし'), discord_dm_enabled, discord_dm_answered_at IS NOT NULL)
  FROM public.users WHERE user_id = p_user_id
$$;
CREATE FUNCTION pg_temp.account_exists(p_user_id text) RETURNS boolean
LANGUAGE sql AS $$ SELECT EXISTS (SELECT 1 FROM auth.users WHERE id = pg_temp.auth_id_of(p_user_id)) $$;

SELECT pg_temp.add_account('t_google', 'google', 'g-1');
SELECT pg_temp.add_account('t_discord', 'discord', 'd-1');
SELECT pg_temp.add_account('t_unfinished', 'google', 'g-2');
SELECT pg_temp.add_account('t_bystander', 'google', 'g-3');

-- 登録
SELECT is(pg_temp.error_as('t_google', pg_temp.register_sql('t_google', 'true')), NULL, 'Googleだけの人も登録できる');
SELECT is(pg_temp.saved('t_google'), 'なし/f/f', 'Googleだけの人は番号が無く、DMを受け取らず、未回答のまま');
SELECT is(
  pg_temp.error_as('t_discord', pg_temp.register_sql('t_discord', 'NULL')),
  '23502', 'Discordの人は、DMの回答が無いと登録できない'
);
SELECT is(pg_temp.saved('t_discord'), NULL, '拒否された登録は何も残さない');
SELECT is(pg_temp.error_as('t_discord', pg_temp.register_sql('t_discord', 'true')), NULL, 'Discordの人は回答と一緒に登録できる');
SELECT is(pg_temp.saved('t_discord'), 'd-1/t/t', 'Discordの番号と回答が保存される');

-- あとからの連携
SELECT is(
  pg_temp.error_as('t_google', 'SELECT sync_current_user_discord_account()'),
  NULL, '連携していない人が呼んでも失敗しない'
);
SELECT is(pg_temp.saved('t_google'), 'なし/f/f', '連携していない人の番号は空のまま');
SELECT pg_temp.add_account('t_google', 'discord', 'd-2');
SELECT is(pg_temp.error_as('t_google', 'SELECT sync_current_user_discord_account()'), NULL, '連携した人の番号を写せる');
SELECT is(pg_temp.saved('t_google'), 'd-2/f/f', '連携したアカウントの番号になり、DMは未回答のまま');
SELECT is(pg_temp.saved('t_discord'), 'd-1/t/t', 'ほかの利用者の番号は変わらない');
SELECT is(
  pg_temp.error_as('t_google', $$ UPDATE users SET discord_account_id = 'd-9' $$),
  '42501', '番号を直接は書き換えられない'
);
UPDATE public.users SET discord_account_id = 'd-3' WHERE user_id = 't_discord';
UPDATE auth.identities SET provider_id = 'd-3' WHERE provider_id = 'd-2';
SELECT is(
  pg_temp.error_as('t_google', 'SELECT sync_current_user_discord_account()'),
  '23505', 'ほかの利用者が持つ番号は写せない'
);
SELECT is(pg_temp.saved('t_google'), 'd-2/f/f', '写せなかったときは元の番号のまま');
SELECT throws_ok(
  $$ INSERT INTO auth.identities (user_id, provider, provider_id, identity_data)
     VALUES (pg_temp.auth_id_of('t_bystander'), 'google', 'g-1', '{}') $$,
  '23505', NULL, '1つのアカウントを2人の認証の記録につなげない'
);
SELECT is(
  pg_temp.error_as('anon', 'SELECT sync_current_user_discord_account()'),
  '42501', '未ログインは番号を写す関数を呼べない'
);

-- 登録前の認証の記録を消す
SELECT is(
  pg_temp.error_as('anon', 'SELECT discard_current_unregistered_account()'),
  '42501', '未ログインは認証の記録を消せない'
);
SELECT is(
  pg_temp.error_as('t_google', 'SELECT discard_current_unregistered_account()'),
  '42501', '登録済みの人の認証の記録は消せない'
);
SELECT ok(pg_temp.account_exists('t_google'), '登録済みの人の認証の記録は残る');
SELECT is(
  pg_temp.error_as('t_unfinished', 'SELECT discard_current_unregistered_account()'),
  NULL, '登録を終えていない本人は消せる'
);
SELECT ok(
  NOT pg_temp.account_exists('t_unfinished') AND pg_temp.account_exists('t_bystander'),
  '消えるのは本人の認証の記録だけ'
);
SELECT is(
  pg_temp.error_as('t_unfinished', pg_temp.register_sql('t_unfinished', 'false')),
  '42501', '消したあとに残ったトークンでは登録できない'
);
SELECT is(pg_temp.saved('t_unfinished'), NULL, '消したあとに利用者の行は作られない');
SELECT lives_ok(
  $$ SELECT pg_temp.add_account('t_google', 'google', 'g-2') $$,
  '空いたアカウントは、登録済みの利用者に連携できる'
);

-- チャンネルに入れない、連携していない参加者
SELECT pg_temp.add_users('t_gm', 't_linked', 't_unlinked', 't_pending');
UPDATE public.users SET discord_account_id = 'd-linked' WHERE user_id = 't_linked';
INSERT INTO public.game_sessions (game_session_id, session_name, created_by_id, keeper_id)
VALUES ('t_session', '卓', 't_gm', 't_gm');
INSERT INTO public.session_participants (session_id, user_id, participant_type, participant_status)
SELECT 't_session', user_id, 'PLAYER', participant_status::participant_status
FROM (VALUES ('t_linked', 'CONFIRMED'), ('t_unlinked', 'CONFIRMED'), ('t_pending', 'PENDING'))
  AS participants (user_id, participant_status);
CREATE FUNCTION pg_temp.unlinked_sql() RETURNS text LANGUAGE sql AS $$
  SELECT 'SELECT unnest(unlinked_user_ids) FROM get_session_channel_template(''t_session'')'
$$;
SELECT is(
  pg_temp.values_as('t_gm', pg_temp.unlinked_sql()),
  '{t_unlinked}', '主催者には、確定した参加者のうち連携していない人だけが返る'
);
SELECT is(pg_temp.values_as('t_linked', pg_temp.unlinked_sql()), '{}', 'ほかの参加者には返らない');
SELECT is(pg_temp.values_as('t_discord', pg_temp.unlinked_sql()), '{}', '参加していない人には返らない');
SELECT is(pg_temp.error_as('anon', pg_temp.unlinked_sql()), '42501', '未ログインでは呼べない');

SELECT * FROM finish();
ROLLBACK;
