-- 結果と振り返りは、主催者と参加が確定した人にだけ関数で返り、主催者が完了したセッションにだけ書ける
BEGIN;
\ir helpers/actors.psql
SELECT plan(40);

SELECT pg_temp.add_users('t_creator', 't_keeper', 't_player', 't_spectator', 't_applicant', 't_withdrawn', 't_outsider');
INSERT INTO public.game_sessions
  (game_session_id, session_name, created_by_id, keeper_id, session_phase, recap_result, recap_body)
VALUES
  ('t_session', '卓', 't_creator', 't_keeper', 'COMPLETED', '全員生還', 'おつかれさまでした'),
  ('t_ongoing', '進行中の卓', 't_creator', 't_keeper', 'IN_PROGRESS', NULL, NULL),
  ('t_cancelled', '中止の卓', 't_creator', 't_keeper', 'CANCELLED', NULL, NULL);
INSERT INTO public.session_participants
  (session_id, user_id, participant_type, participant_status, applied_at, approved_at)
VALUES
  ('t_session', 't_keeper', 'KEEPER', 'CONFIRMED', now(), now()),
  ('t_session', 't_player', 'PLAYER', 'CONFIRMED', now(), now()),
  ('t_session', 't_spectator', 'SPECTATOR', 'CONFIRMED', now(), now()),
  ('t_session', 't_applicant', 'PLAYER', 'PENDING', now(), NULL),
  ('t_session', 't_withdrawn', 'PLAYER', 'WITHDRAWN', now(), now());

CREATE TEMP TABLE viewers (actor text, label text, can_read boolean);
INSERT INTO viewers VALUES
  ('anon', '未ログイン', false),
  ('t_creator', '参加していない作成者', true),
  ('t_keeper', 'GM', true),
  ('t_player', '確定した PL', true),
  ('t_spectator', '確定した観戦者', true),
  ('t_applicant', '申請中の人', false),
  ('t_withdrawn', '辞退した人', false),
  ('t_outsider', '関係のない人', false);

SELECT is(
  CASE WHEN actor = 'anon'
    THEN ARRAY[pg_temp.error_as(actor, $$ SELECT get_session_recap('t_session') $$)]
    ELSE pg_temp.values_as(actor, $$ SELECT get_session_recap('t_session') $$) END,
  CASE WHEN actor = 'anon' THEN '{42501}'
    WHEN can_read THEN ARRAY['(全員生還,おつかれさまでした)']
    ELSE '{}' END,
  label || 'に返る、結果と振り返り'
) FROM viewers;

-- 列は、読める人でも直接は読めない
SELECT is(
  pg_temp.error_as(actor, format('SELECT %I FROM game_sessions', column_name)),
  '42501', label || 'は ' || column_name || ' を直接は読めない'
) FROM viewers, unnest(ARRAY['recap_result', 'recap_body']) AS column_name;

-- 主催者は完了したセッションにだけ書ける
SELECT is(
  pg_temp.error_as('t_creator', format(
    'UPDATE game_sessions SET %I = %L WHERE game_session_id = %L', column_name, '結末', session_id
  )),
  '23514', session_id || ' の ' || column_name || ' には書けない'
) FROM unnest(ARRAY['recap_result', 'recap_body']) AS column_name,
  unnest(ARRAY['t_ongoing', 't_cancelled']) AS session_id;
SELECT is(
  pg_temp.error_as('t_creator', $$
    UPDATE game_sessions SET session_phase = 'COMPLETED', recap_result = '結末', recap_body = '感想'
    WHERE game_session_id = 't_ongoing' $$),
  NULL, '完了にするのと同時に書ける'
);
SELECT is(
  pg_temp.error_as('t_creator', format(
    'UPDATE game_sessions SET %I = %L WHERE game_session_id = %L', column_name, repeat('あ', size), 't_session'
  )),
  expected, column_name || ' の' || size || '文字'
) FROM (VALUES
  ('recap_result', 30, NULL), ('recap_result', 31, '23514'),
  ('recap_body', 2000, NULL), ('recap_body', 2001, '23514')
) AS limits (column_name, size, expected);

CREATE TEMP TABLE non_managers AS
  SELECT actor, label FROM viewers WHERE actor NOT IN ('t_creator', 't_keeper');
SELECT is(
  pg_temp.error_as(actor, $$ UPDATE game_sessions SET recap_result = '書き換え', recap_body = '書き換え' $$),
  CASE WHEN actor = 'anon' THEN '42501' END, label || 'の書き込み'
) FROM non_managers;
SELECT is_empty(
  $$ SELECT 1 FROM public.game_sessions WHERE '書き換え' IN (recap_result, recap_body) $$,
  '主催者でない人の書き込みでは、どのセッションも変わらない'
);

SELECT * FROM finish();
ROLLBACK;
