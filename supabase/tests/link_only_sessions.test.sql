-- URL を知っている人だけのセッションは、ID を指定したときだけ、完了するまで読める
BEGIN;
\ir helpers/actors.psql
SELECT plan(16);

SELECT pg_temp.add_users('t_creator', 't_keeper', 't_player', 't_outsider');
INSERT INTO public.game_sessions
  (game_session_id, session_name, created_by_id, keeper_id, visibility, session_phase)
VALUES
  ('public', '公開', 't_creator', 't_keeper', 'PUBLIC', 'RECRUITING'),
  ('link', 'URL限定', 't_creator', 't_keeper', 'LINK_ONLY', 'RECRUITING'),
  ('other_link', '別のURL限定', 't_creator', 't_keeper', 'LINK_ONLY', 'RECRUITING'),
  ('public_ended', '完了した公開', 't_creator', 't_keeper', 'PUBLIC', 'COMPLETED'),
  ('link_ended', '完了したURL限定', 't_creator', 't_keeper', 'LINK_ONLY', 'COMPLETED');
INSERT INTO public.session_participants
  (session_id, user_id, participant_type, participant_status)
SELECT game_session_id, user_id, participant_type::participant_type, 'CONFIRMED'
FROM public.game_sessions,
  (VALUES ('t_keeper', 'KEEPER'), ('t_player', 'PLAYER')) AS members (user_id, participant_type);
INSERT INTO public.session_links (link_id, session_id, url)
SELECT 'link_' || game_session_id, game_session_id, 'https://example.com' FROM public.game_sessions;

CREATE TEMP TABLE viewers (actor text, label text);
INSERT INTO viewers VALUES ('anon', '未ログイン'), ('t_outsider', '他人');

-- ID を指定しない読み出し
SELECT is(
  pg_temp.values_as(actor, 'SELECT game_session_id FROM game_sessions'),
  '{public,public_ended}', label || 'の読み出しに、URL を知っている人だけのセッションは返らない'
) FROM viewers;
SELECT is(
  pg_temp.values_as(actor, $$ SELECT game_session_id FROM game_sessions WHERE visibility = 'LINK_ONLY' $$),
  '{}', label || 'が公開範囲で絞っても、URL を知っている人だけのセッションは返らない'
) FROM viewers;
SELECT is(
  pg_temp.values_as(actor, 'SELECT DISTINCT session_id FROM session_participants'),
  '{public,public_ended}', label || 'の読み出しに、URL を知っている人だけのセッションの参加者は返らない'
) FROM viewers;
SELECT is(
  pg_temp.values_as(actor, 'SELECT session_id FROM session_links'),
  '{}', label || 'の読み出しに、リンクは返らない'
) FROM viewers;

-- ID を指定した読み出し。API はヘッダーを request.headers に入れて渡す
SELECT set_config('request.headers', '{"x-session-id":"link"}', true) AS headers \gset
SELECT is(
  pg_temp.values_as(actor, $$ SELECT game_session_id FROM game_sessions WHERE visibility = 'LINK_ONLY' $$),
  '{link}', label || 'が ID を指定すると、その1件だけを読める'
) FROM viewers;
SELECT is(
  pg_temp.values_as(actor, 'SELECT DISTINCT session_id FROM session_participants'),
  '{link,public,public_ended}', label || 'が ID を指定すると、その1件の参加者も読める'
) FROM viewers;

SELECT set_config('request.headers', '{"x-session-id":"link_ended"}', true) AS headers \gset
SELECT is(
  pg_temp.values_as(actor, $$ SELECT game_session_id FROM game_sessions WHERE visibility = 'LINK_ONLY' $$),
  '{}', label || 'は、完了したセッションを、ID を指定しても読めない'
) FROM viewers;
SELECT is(
  pg_temp.values_as(actor, 'SELECT DISTINCT session_id FROM session_participants'),
  '{public,public_ended}', label || 'は、完了したセッションの参加者を、ID を指定しても読めない'
) FROM viewers;

SELECT * FROM finish();
ROLLBACK;
