-- 主催者だけの値・主催者と本人だけの値は、見てよい人にだけ関数で返り、列を直接は読めない
BEGIN;
\ir helpers/actors.psql
SELECT plan(100);

SELECT pg_temp.add_users('t_creator', 't_keeper', 't_player', 't_applicant');
INSERT INTO public.game_sessions
  (game_session_id, session_name, created_by_id, keeper_id, session_memo, completion_note, cancel_reason)
VALUES
  ('t_session', '卓', 't_creator', 't_keeper', '黒幕は村長', '次は来月', '人数が集まらなかった');
INSERT INTO public.session_participants
  (session_id, user_id, participant_type, participant_status, character_sheet_url, application_message, withdrawal_reason)
SELECT 't_session', user_id, participant_type::participant_type, participant_status::participant_status,
  'https://example.com/' || user_id, user_id || 'の一言', user_id || 'の理由'
FROM (VALUES
  ('t_keeper', 'KEEPER', 'CONFIRMED'),
  ('t_player', 'PLAYER', 'CONFIRMED'),
  ('t_applicant', 'PLAYER', 'PENDING')
) AS participants (user_id, participant_type, participant_status);

-- rows は行を見られる参加者、private は公開しない値まで見られる参加者
CREATE TEMP TABLE viewers (actor text, label text, is_manager boolean, rows text[], private text[]);
INSERT INTO viewers VALUES
  ('anon', '未ログイン', false, '{t_keeper,t_player}', '{}'),
  ('t_creator', '参加していない作成者', true, '{t_applicant,t_keeper,t_player}', '{t_applicant,t_keeper,t_player}'),
  ('t_keeper', 'GM', true, '{t_applicant,t_keeper,t_player}', '{t_applicant,t_keeper,t_player}'),
  ('t_player', '参加者', false, '{t_keeper,t_player}', '{t_player}'),
  ('t_applicant', '申請中の人', false, '{t_applicant,t_keeper,t_player}', '{t_applicant}');

-- 列は、主催者でも直接は読めない。絞り込みに使って値を推測することもできない
CREATE TEMP TABLE private_columns (table_name text, column_name text);
INSERT INTO private_columns VALUES
  ('game_sessions', 'session_memo'),
  ('game_sessions', 'completion_note'),
  ('game_sessions', 'cancel_reason'),
  ('session_participants', 'character_sheet_url'),
  ('session_participants', 'application_message'),
  ('session_participants', 'withdrawal_reason');
SELECT is(
  pg_temp.error_as(actor, format('SELECT * FROM %I', table_name)),
  '42501', label || 'は ' || table_name || ' の全部の列を読めない'
) FROM viewers, (SELECT DISTINCT table_name FROM private_columns) AS tables;
SELECT is(
  pg_temp.error_as(actor, format('SELECT %I FROM %I', column_name, table_name)),
  '42501', label || 'は ' || column_name || ' を読めない'
) FROM viewers, private_columns;
SELECT is(
  pg_temp.error_as(actor, format('SELECT created_at FROM %I WHERE %I IS NOT NULL', table_name, column_name)),
  '42501', label || 'は ' || column_name || ' で絞り込めない'
) FROM viewers, private_columns;

SELECT is(
  CASE WHEN actor = 'anon'
    THEN ARRAY[pg_temp.error_as(actor, $$ SELECT get_session_manager_notes('t_session') $$)]
    ELSE pg_temp.values_as(actor, $$ SELECT get_session_manager_notes('t_session') $$) END,
  CASE WHEN actor = 'anon' THEN '{42501}'
    WHEN is_manager THEN ARRAY['(黒幕は村長,次は来月,人数が集まらなかった)']
    ELSE '{}' END,
  label || 'に返る、主催者だけの値'
) FROM viewers;
SELECT is(
  CASE WHEN actor = 'anon'
    THEN ARRAY[pg_temp.error_as(actor, $$ SELECT get_session_participant_private_fields('t_session') $$)]
    ELSE pg_temp.values_as(actor, $$ SELECT get_session_participant_private_fields('t_session') $$) END,
  CASE WHEN actor = 'anon' THEN '{42501}'
    ELSE ARRAY(
      SELECT format('(%1$s,https://example.com/%1$s,%1$sの一言,%1$sの理由)', user_id)
      FROM unnest(private) AS user_id
    ) END,
  label || 'に返る、主催者と本人だけの値'
) FROM viewers;

-- 登録済みかどうかは、行を見られる人には見える
SELECT is(
  pg_temp.values_as(actor, 'SELECT user_id FROM session_participants WHERE has_character_sheet'),
  rows, label || 'に、キャラクターシートを登録済みだと分かる参加者'
) FROM viewers;

-- 承認される前に取り下げた申請は、申請中と同じ人にだけ見える。確定したあとの辞退は、確定の参加と同じに見える
CREATE TEMP TABLE withdrawals (label text, applied_at timestamptz, approved_at timestamptz, is_public boolean);
INSERT INTO withdrawals VALUES
  ('一度も承認されていない', '2026-12-02', NULL, false),
  ('確定したあとに申請し直して取り下げた', '2026-12-02', '2026-12-01', false),
  ('確定したあとに辞退した', '2026-12-01', '2026-12-02', true);
CREATE FUNCTION pg_temp.rows_after_withdrawal(p_actor text, p_applied_at timestamptz, p_approved_at timestamptz)
RETURNS text[] LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.session_participants
  SET participant_status = 'WITHDRAWN', applied_at = p_applied_at, approved_at = p_approved_at
  WHERE session_id = 't_session' AND user_id = 't_applicant';
  RETURN pg_temp.values_as(p_actor, 'SELECT user_id FROM session_participants');
END;
$$;
SELECT is(
  pg_temp.rows_after_withdrawal(actor, applied_at, approved_at),
  CASE WHEN is_public THEN '{t_applicant,t_keeper,t_player}' ELSE rows END,
  viewers.label || 'に見える参加者（' || withdrawals.label || '）'
) FROM viewers, withdrawals;

SELECT * FROM finish();
ROLLBACK;
