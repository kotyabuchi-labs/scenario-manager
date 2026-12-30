-- セッション・参加者・リンクを読める範囲を、閲覧者とセッションの状態の組み合わせで確かめる
BEGIN;
\ir helpers/actors.psql
SELECT plan(28);

SELECT pg_temp.add_users('t_creator', 't_keeper', 't_player', 't_outsider');
INSERT INTO public.scenarios (scenario_id, name, scenario_system_id, created_by_id)
VALUES ('t_scenario', 'シナリオ', '00000000000000000000000001', 't_creator');

INSERT INTO public.game_sessions
  (game_session_id, session_name, scenario_id, created_by_id, keeper_id, visibility)
VALUES
  ('public', '公開', 't_scenario', 't_creator', NULL, 'PUBLIC'),
  ('empty', '限定で参加者なし', 't_scenario', 't_creator', NULL, 'FOLLOWERS_ONLY'),
  ('confirmed', '限定で参加が確定', 't_scenario', 't_creator', 't_keeper', 'FOLLOWERS_ONLY'),
  ('pending', '限定で承認待ち', 't_scenario', 't_creator', NULL, 'FOLLOWERS_ONLY'),
  -- GM は、参加者の行の状態によらず読める
  ('gm_left', '限定でGMの参加の行だけ辞退', 't_scenario', 't_creator', 't_keeper', 'FOLLOWERS_ONLY');
INSERT INTO public.session_participants
  (session_id, user_id, participant_type, participant_status)
VALUES
  ('confirmed', 't_keeper', 'KEEPER', 'CONFIRMED'),
  ('confirmed', 't_player', 'PLAYER', 'CONFIRMED'),
  ('confirmed', 't_outsider', 'PLAYER', 'WITHDRAWN'),
  ('pending', 't_player', 'PLAYER', 'PENDING'),
  ('gm_left', 't_keeper', 'KEEPER', 'WITHDRAWN');

CREATE TEMP TABLE viewers (actor text, label text, readable text[], linked text[]);
INSERT INTO viewers VALUES
  ('anon', '未ログイン', '{public}', '{}'),
  ('t_creator', '作成者', '{confirmed,empty,gm_left,pending,public}', '{confirmed,empty,gm_left,pending,public}'),
  ('t_keeper', 'GM', '{confirmed,gm_left,public}', '{confirmed,gm_left}'),
  ('t_player', '参加者', '{confirmed,pending,public}', '{confirmed}'),
  -- 関係の無いセッションも、辞退したセッションも読めない
  ('t_outsider', '他人', '{public}', '{}');

-- 作成者は、どのセッションにも参加していない
SELECT is(
  pg_temp.values_as(actor, 'SELECT game_session_id FROM game_sessions'),
  readable, label || 'が読めるセッション'
) FROM viewers;
SELECT is(
  pg_temp.values_as(actor, 'SELECT gs.game_session_id FROM scenarios JOIN game_sessions gs USING (scenario_id)'),
  readable, label || 'がシナリオから結合して読めるセッション'
) FROM viewers;

-- どのセッションにも参加者とリンクを付け、返るべきときに空でないことを確かめる。
-- 作成者の参加の行は、作成者以外が読める範囲を変えない。
INSERT INTO public.session_participants (session_id, user_id, participant_status)
SELECT game_session_id, 't_creator', 'CONFIRMED' FROM public.game_sessions;
INSERT INTO public.session_links (link_id, session_id, url)
SELECT 'link_' || game_session_id, game_session_id, 'https://example.com' FROM public.game_sessions;

SELECT is(
  pg_temp.values_as(actor, 'SELECT DISTINCT session_id FROM session_participants'),
  readable, label || 'が参加者を読めるセッション'
) FROM viewers;
SELECT is(
  pg_temp.values_as(actor, 'SELECT DISTINCT sp.session_id FROM users JOIN session_participants sp USING (user_id)'),
  readable, label || 'が利用者から結合して参加者を読めるセッション'
) FROM viewers;
SELECT is(
  pg_temp.values_as(actor, 'SELECT session_id FROM session_links'),
  linked, label || 'がリンクを読めるセッション'
) FROM viewers;

-- 読めないフォロワーのみのセッションへの申請
SELECT is(
  pg_temp.error_as('t_outsider', $$
    INSERT INTO session_participants (session_id, user_id, participant_type, participant_status)
    VALUES ('empty', 't_outsider', 'PLAYER', 'PENDING')
  $$),
  '42501', '読めないフォロワーのみのセッションには申請できない'
);
SELECT is(
  pg_temp.values_as('t_outsider', 'SELECT game_session_id FROM game_sessions'),
  '{public}', '申請を拒否されたあとも読めないまま'
);
SELECT is_empty(
  $$ SELECT 1 FROM public.session_participants WHERE session_id = 'empty' AND user_id = 't_outsider' $$,
  '拒否された申請の行は残らない'
);

SELECT * FROM finish();
ROLLBACK;
