-- 利用者の公開しない列は本人だけが関数で読め、画像の値から Discord のアカウント ID が漏れない
BEGIN;
\ir helpers/actors.psql
SELECT plan(39);

SELECT pg_temp.add_users('t_other', '0000000000000000000000TEST', '0000000000000000000000VVVV');
\set own '0000000000000000000000TEST'
\set other '0000000000000000000000VVVV'
INSERT INTO public.game_sessions (game_session_id, session_name, created_by_id)
VALUES ('t_session', '卓', 't_other');
INSERT INTO public.session_participants (session_id, user_id, participant_status)
VALUES ('t_session', 't_other', 'CONFIRMED');

CREATE TEMP TABLE viewers (actor text, label text);
INSERT INTO viewers VALUES ('anon', '未ログイン'), (:'own', 'ログイン中の利用者');
CREATE TEMP TABLE private_columns (name text);
INSERT INTO private_columns VALUES
  ('auth_user_id'), ('discord_account_id'), ('discord_dm_enabled'), ('discord_dm_answered_at');

SELECT is(
  pg_temp.error_as(actor, format('SELECT %I FROM users', name)),
  '42501', label || 'は ' || name || ' を読めない'
) FROM viewers, private_columns;
-- 値を返さなくても、一致したかどうかから推測できる
SELECT is(
  pg_temp.error_as(actor, format('SELECT user_id FROM users WHERE %I IS NOT NULL', name)),
  '42501', label || 'は ' || name || ' で絞り込めない'
) FROM viewers, private_columns;
SELECT is(
  pg_temp.error_as(actor, format('SELECT u.%I FROM session_participants JOIN users u USING (user_id)', name)),
  '42501', label || 'は参加者から結合して ' || name || ' を読めない'
) FROM viewers, private_columns;
SELECT is(pg_temp.error_as(actor, 'SELECT * FROM users'), '42501', label || 'は全部の列を読めない')
FROM viewers;
SELECT is(
  pg_temp.error_as(actor, $$
    SELECT user_id, user_name, nickname, bio, image, role, favorite_scenarios, lastlogin_at, created_at, updated_at
    FROM users
  $$),
  NULL, label || 'は公開する列を読める'
) FROM viewers;

SELECT is(
  pg_temp.error_as('anon', 'SELECT get_current_user()'),
  '42501', '未ログインは本人の行を読む関数を呼べない'
);
SELECT is(
  pg_temp.values_as(:'own', 'SELECT auth_user_id FROM get_current_user()'),
  ARRAY[pg_temp.auth_id_of(:'own')::text], '関数で返るのは本人の行だけ'
);

-- 認証の ID で本人を絞る更新のポリシーは、その列を読めなくても効く
SELECT is(
  pg_temp.error_as(:'own', format('UPDATE users SET nickname = %L WHERE user_id IN (%L, %L)', '変更後', :'own', :'other')),
  NULL, '自分の名前の更新は通る'
);
SELECT results_eq(
  $$ SELECT user_id::text FROM public.users WHERE nickname = '変更後' $$,
  ARRAY[:'own'], '名前が変わるのは本人の行だけ'
);

-- 画像は誰でも読めるので、アカウント ID の入る値は保存の時点で拒む
\set file 8c85bf4ea0a17e2ece14a747121ea01d.png
CREATE TEMP TABLE images (image text, code text, label text);
INSERT INTO images VALUES
  ('/api/avatars/' || :'own' || '/a_8c85bf4ea0a17e2ece14a747121ea01d.gif', NULL, '自分の動く画像は保存できる'),
  ('/api/avatars/' || :'own' || '/' || :'file', NULL, '自分の画像は保存できる'),
  ('https://cdn.discordapp.com/avatars/1/' || :'file', '23514', 'Discord の URL は保存できない'),
  ('/api/avatars/' || :'own' || '/' || :'file' || '?from=https://cdn.discordapp.com/avatars/1/' || :'file',
    '23514', 'Discord の URL を付け足した値は保存できない'),
  ('/api/avatars/1/' || :'file', '23514', 'アカウント ID のパスは保存できない'),
  ('/api/avatars/' || :'other' || '/' || :'file', '23514', 'ほかの利用者の画像のパスは保存できない');
SELECT is(
  pg_temp.error_as(:'own', format('UPDATE users SET image = %L WHERE user_id = %L', image, :'own')),
  code, label
) FROM images;
SELECT is(
  (SELECT image FROM public.users WHERE user_id = :'own'),
  '/api/avatars/' || :'own' || '/' || :'file', '拒否された値は残らない'
);

SELECT * FROM finish();
ROLLBACK;
