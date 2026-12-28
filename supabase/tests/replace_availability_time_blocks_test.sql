-- replace_availability_time_blocks（空き時間の全置換 RPC）の認可のテスト
-- 実行: supabase test db（ローカルの DB にだけ流す。トランザクションの中で動き、最後に巻き戻す）
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(13);

-- ---------------------------------------------------------------------------
-- データ
--   S1: 募集中・日程調整中。alice・bob は確定済みの参加者、carol は申請中、gm は作成者
--   S2: 日程確定済み。alice は確定済みの参加者
-- ---------------------------------------------------------------------------
INSERT INTO users (user_id, auth_user_id, user_name, nickname) VALUES
  ('TEST_U_ALICE', '00000000-0000-0000-0000-00000000000a', 'test_alice', 'alice'),
  ('TEST_U_BOB',   '00000000-0000-0000-0000-00000000000b', 'test_bob',   'bob'),
  ('TEST_U_CAROL', '00000000-0000-0000-0000-00000000000c', 'test_carol', 'carol'),
  ('TEST_U_GM',    '00000000-0000-0000-0000-0000000000ff', 'test_gm',    'gm');

INSERT INTO game_sessions (game_session_id, created_by_id, session_name, session_description, session_phase, schedule_phase, recruited_player_count, remaining_seat_count) VALUES
  ('TEST_S1', 'TEST_U_GM', 'テスト卓1', '説明', 'RECRUITING', 'ADJUSTING', 4, 4),
  ('TEST_S2', 'TEST_U_GM', 'テスト卓2', '説明', 'RECRUITING', 'CONFIRMED', 4, 4);

INSERT INTO session_participants (session_id, user_id, participant_status) VALUES
  ('TEST_S1', 'TEST_U_ALICE', 'CONFIRMED'),
  ('TEST_S1', 'TEST_U_BOB',   'CONFIRMED'),
  ('TEST_S1', 'TEST_U_CAROL', 'PENDING'),
  ('TEST_S2', 'TEST_U_ALICE', 'CONFIRMED');

INSERT INTO session_availability_time_blocks (availability_time_block_id, session_id, user_id, start_at, end_at) VALUES
  ('TEST_B_BOB_1', 'TEST_S1', 'TEST_U_BOB', '2027-01-10 10:00+00', '2027-01-10 13:00+00');

-- 指定した auth.uid() の authenticated として振る舞う
CREATE FUNCTION pg_temp.act_as(p_sub text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_sub, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
END;
$$;

-- ---------------------------------------------------------------------------
-- 権限: 書き込みの RPC は anon から実行できない
-- ---------------------------------------------------------------------------
SELECT ok(
  NOT has_function_privilege('anon', 'public.replace_availability_time_blocks(text, text, jsonb)', 'EXECUTE'),
  'anon は replace_availability_time_blocks を実行できない'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.replace_confirmed_schedule_time_blocks(text, text, jsonb, timestamptz)', 'EXECUTE'),
  'anon は replace_confirmed_schedule_time_blocks を実行できない'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.create_session_transaction(text, text, text, text, text, timestamptz, integer, text, boolean, session_visibility, participant_type, jsonb, jsonb)', 'EXECUTE'),
  'anon は create_session_transaction を実行できない'
);
SELECT ok(
  has_function_privilege('authenticated', 'public.replace_availability_time_blocks(text, text, jsonb)', 'EXECUTE'),
  'authenticated は replace_availability_time_blocks を実行できる'
);

-- ---------------------------------------------------------------------------
-- 認可
-- ---------------------------------------------------------------------------
-- 未認証（claims なし）は拒否
SET LOCAL role authenticated;
SELECT throws_ok(
  $$ SELECT * FROM replace_availability_time_blocks('TEST_S1', 'TEST_U_BOB', '[]'::jsonb) $$,
  '42501', NULL,
  '未認証では呼べない'
);
RESET role;

-- alice が bob の空き時間を消そうとすると拒否され、bob の行は残る
SELECT pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
SELECT throws_ok(
  $$ SELECT * FROM replace_availability_time_blocks('TEST_S1', 'TEST_U_BOB', '[]'::jsonb) $$,
  '42501', NULL,
  'ほかの人の空き時間は置き換えられない'
);
RESET role;
SELECT is(
  (SELECT count(*)::int FROM session_availability_time_blocks WHERE session_id = 'TEST_S1' AND user_id = 'TEST_U_BOB'),
  1,
  '拒否されたあとも bob の空き時間は残っている'
);

-- alice は自分の空き時間を置き換えられる
SELECT pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
SELECT is(
  (SELECT count(*)::int FROM replace_availability_time_blocks(
    'TEST_S1', 'TEST_U_ALICE',
    '[{"availabilityTimeBlockId":"TEST_B_ALICE_1","startAt":"2027-01-11T10:00:00Z","endAt":"2027-01-11T12:00:00Z"}]'::jsonb
  )),
  1,
  '確定済みの参加者は自分の空き時間を置き換えられる'
);
RESET role;

-- 申請中（PENDING）の carol は自分の分でも拒否
SELECT pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
SELECT throws_ok(
  $$ SELECT * FROM replace_availability_time_blocks('TEST_S1', 'TEST_U_CAROL', '[]'::jsonb) $$,
  '42501', NULL,
  '確定していない参加者は提出できない'
);
RESET role;

-- 作成者（参加者ではない）は自分の分を置き換えられる
SELECT pg_temp.act_as('00000000-0000-0000-0000-0000000000ff');
SELECT lives_ok(
  $$ SELECT * FROM replace_availability_time_blocks('TEST_S1', 'TEST_U_GM', '[]'::jsonb) $$,
  '主催者は自分の空き時間を置き換えられる'
);
RESET role;

-- 日程が確定済みのセッションには出せない
SELECT pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
SELECT throws_ok(
  $$ SELECT * FROM replace_availability_time_blocks('TEST_S2', 'TEST_U_ALICE', '[]'::jsonb) $$,
  '22023', NULL,
  '日程が確定したあとは提出できない'
);
-- 存在しないセッションには出せない
SELECT throws_ok(
  $$ SELECT * FROM replace_availability_time_blocks('TEST_NO_SUCH', 'TEST_U_ALICE', '[]'::jsonb) $$,
  '42501', NULL,
  '存在しないセッションには提出できない'
);
RESET role;

-- alice の置き換えは alice の行だけに効いている
SELECT is(
  (SELECT count(*)::int FROM session_availability_time_blocks WHERE session_id = 'TEST_S1'),
  2,
  'S1 には bob の1件と alice の1件だけが残る'
);

SELECT * FROM finish();
ROLLBACK;
