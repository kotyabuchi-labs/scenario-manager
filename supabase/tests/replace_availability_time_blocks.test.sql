-- replace_availability_time_blocks（空き時間の全置換 RPC）の認可
BEGIN;
\ir helpers/actors.psql
SELECT plan(13);

-- t_adjusting: 募集中・日程調整中。t_alice・t_bob は確定済みの参加者、t_carol は申請中、t_gm は作成者
-- t_confirmed: 日程確定済み。t_alice は確定済みの参加者
SELECT pg_temp.add_users('t_alice', 't_bob', 't_carol', 't_gm');
INSERT INTO public.game_sessions
  (game_session_id, created_by_id, session_name, schedule_phase, recruited_player_count, remaining_seat_count)
VALUES
  ('t_adjusting', 't_gm', 'テスト卓1', 'ADJUSTING', 4, 4),
  ('t_confirmed', 't_gm', 'テスト卓2', 'CONFIRMED', 4, 4);
INSERT INTO public.session_participants (session_id, user_id, participant_status) VALUES
  ('t_adjusting', 't_alice', 'CONFIRMED'),
  ('t_adjusting', 't_bob', 'CONFIRMED'),
  ('t_adjusting', 't_carol', 'PENDING'),
  ('t_confirmed', 't_alice', 'CONFIRMED');
INSERT INTO public.session_availability_time_blocks
  (availability_time_block_id, session_id, user_id, start_at, end_at)
VALUES
  ('t_block_bob', 't_adjusting', 't_bob', '2027-01-10 10:00+00', '2027-01-10 13:00+00');

-- 書き込みの RPC は、未ログインから実行できない
SELECT ok(
  NOT has_function_privilege('anon', signature, 'EXECUTE'),
  '未ログインは ' || signature || ' を実行できない'
) FROM unnest(ARRAY[
  'public.replace_availability_time_blocks(text, text, jsonb, timestamptz)',
  'public.replace_confirmed_schedule_time_blocks(text, text, jsonb, timestamptz, timestamptz)',
  'public.create_session_transaction(text, text, text, text, text, timestamptz, integer, text, boolean, session_visibility, participant_type, jsonb, jsonb, text)'
]) AS signature;

CREATE FUNCTION pg_temp.replace_as(p_actor text, p_session_id text, p_user_id text, p_blocks jsonb DEFAULT '[]')
RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.error_as(p_actor, format(
    'SELECT * FROM replace_availability_time_blocks(%L, %L, %L)', p_session_id, p_user_id, p_blocks
  ))
$$;

SELECT is(pg_temp.replace_as('anon', 't_adjusting', 't_bob'), '42501', '未ログインでは呼べない');
SELECT is(pg_temp.replace_as('t_alice', 't_adjusting', 't_bob'), '42501', 'ほかの人の空き時間は置き換えられない');
SELECT is(
  (SELECT count(*)::int FROM public.session_availability_time_blocks WHERE user_id = 't_bob'),
  1, '拒否されたあとも t_bob の空き時間は残っている'
);
SELECT is(
  pg_temp.replace_as('t_alice', 't_adjusting', 't_alice',
    '[{"availabilityTimeBlockId":"t_block_alice","startAt":"2027-01-11T10:00:00Z","endAt":"2027-01-11T12:00:00Z"}]'),
  NULL, '確定済みの参加者は自分の空き時間を置き換えられる'
);
SELECT is(pg_temp.replace_as('t_carol', 't_adjusting', 't_carol'), '42501', '確定していない参加者は提出できない');
SELECT is(pg_temp.replace_as('t_gm', 't_adjusting', 't_gm'), NULL, '主催者は自分の空き時間を置き換えられる');
SELECT is(pg_temp.replace_as('t_alice', 't_confirmed', 't_alice'), '22023', '日程が確定したあとは提出できない');
SELECT is(pg_temp.replace_as('t_alice', 't_no_such', 't_alice'), '42501', '存在しないセッションには提出できない');
SELECT results_eq(
  $$ SELECT availability_time_block_id::text FROM public.session_availability_time_blocks WHERE session_id = 't_adjusting' ORDER BY 1 $$,
  ARRAY['t_block_alice', 't_block_bob'], '置き換えは本人の行だけに効いている'
);
SELECT ok(
  has_function_privilege('authenticated', 'public.replace_availability_time_blocks(text, text, jsonb, timestamptz)', 'EXECUTE'),
  'ログイン中の利用者は空き時間の関数を実行できる'
);

SELECT * FROM finish();
ROLLBACK;
