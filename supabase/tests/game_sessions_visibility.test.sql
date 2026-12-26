-- game_sessions の公開範囲（0034）: 誰がフォロワー限定のセッションを読めるか
BEGIN;
SELECT plan(12);

INSERT INTO public.users (user_id, user_name, nickname, auth_user_id) VALUES
  ('t_owner', 't_owner', '作成者', '00000000-0000-0000-0000-000000000001'),
  ('t_keeper', 't_keeper', 'GM', '00000000-0000-0000-0000-000000000002'),
  ('t_player', 't_player', '参加者', '00000000-0000-0000-0000-000000000003'),
  ('t_pending', 't_pending', '申請中', '00000000-0000-0000-0000-000000000004'),
  ('t_withdrawn', 't_withdrawn', '辞退', '00000000-0000-0000-0000-000000000005'),
  ('t_stranger', 't_stranger', '他人', '00000000-0000-0000-0000-000000000006'),
  ('t_keeper_fan', 't_keeper_fan', 'GMのフォロワー', '00000000-0000-0000-0000-000000000007'),
  ('t_owner_fan', 't_owner_fan', '作成者のフォロワー', '00000000-0000-0000-0000-000000000008');

INSERT INTO public.user_follows (follower_id, followee_id) VALUES
  ('t_keeper_fan', 't_keeper'),
  ('t_owner_fan', 't_owner'),
  -- 主催者がフォローしているだけの人は、フォロワーではない
  ('t_keeper', 't_stranger');

INSERT INTO public.game_sessions
  (game_session_id, session_name, session_description, created_by_id, keeper_id,
   visibility, max_participant_count, remaining_seat_count)
VALUES
  ('t_public', '全体公開', '', 't_owner', 't_keeper', 'PUBLIC', 4, 4),
  ('t_followers', 'フォロワー限定', '', 't_owner', 't_keeper', 'FOLLOWERS_ONLY', 4, 4);

INSERT INTO public.session_participants
  (session_id, user_id, participant_type, participant_status)
VALUES
  ('t_followers', 't_player', 'PLAYER', 'CONFIRMED'),
  ('t_followers', 't_pending', 'PLAYER', 'PENDING'),
  ('t_followers', 't_withdrawn', 'PLAYER', 'WITHDRAWN');

-- 閲覧者を切り替えて、読めるテスト用セッションの ID を返す
CREATE FUNCTION pg_temp.visible_as(p_role text, p_auth_uid text)
RETURNS text[]
LANGUAGE plpgsql
AS $$
DECLARE
  v_ids text[];
BEGIN
  PERFORM set_config('role', p_role, true);
  PERFORM set_config(
    'request.jwt.claims',
    CASE WHEN p_auth_uid IS NULL THEN '{"role":"anon"}'
      ELSE json_build_object('sub', p_auth_uid, 'role', p_role)::text END,
    true
  );
  -- 古い auth.uid() は request.jwt.claim.sub だけを読むため、両方を入れる
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_auth_uid, ''), true);
  SELECT coalesce(array_agg(game_session_id::text ORDER BY game_session_id), '{}')
  INTO v_ids
  FROM public.game_sessions
  WHERE game_session_id IN ('t_public', 't_followers');
  PERFORM set_config('role', 'postgres', true);
  RETURN v_ids;
END;
$$;

SELECT is(pg_temp.visible_as('anon', NULL), ARRAY['t_public'],
  '未ログインは全体公開だけ読める');
SELECT is(pg_temp.visible_as('authenticated', '00000000-0000-0000-0000-000000000006'),
  ARRAY['t_public'], '作成者・GM・参加者でない人は全体公開だけ読める');
SELECT is(pg_temp.visible_as('authenticated', '00000000-0000-0000-0000-000000000001'),
  ARRAY['t_followers', 't_public'], '作成者はフォロワー限定も読める');
SELECT is(pg_temp.visible_as('authenticated', '00000000-0000-0000-0000-000000000002'),
  ARRAY['t_followers', 't_public'], 'GMはフォロワー限定も読める');
SELECT is(pg_temp.visible_as('authenticated', '00000000-0000-0000-0000-000000000003'),
  ARRAY['t_followers', 't_public'], '確定した参加者はフォロワー限定も読める');
SELECT is(pg_temp.visible_as('authenticated', '00000000-0000-0000-0000-000000000004'),
  ARRAY['t_followers', 't_public'], '申請中の参加者はフォロワー限定も読める');
SELECT is(pg_temp.visible_as('authenticated', '00000000-0000-0000-0000-000000000005'),
  ARRAY['t_public'], '参加をやめた人はフォロワー限定を読めない');
SELECT is(pg_temp.visible_as('authenticated', '00000000-0000-0000-0000-000000000007'),
  ARRAY['t_followers', 't_public'], 'GMのフォロワーはフォロワー限定も読める');
SELECT is(pg_temp.visible_as('authenticated', '00000000-0000-0000-0000-000000000008'),
  ARRAY['t_public'], 'GMがいるセッションでは、作成者のフォロワーは読めない');
UPDATE public.game_sessions SET keeper_id = NULL WHERE game_session_id = 't_followers';
SELECT is(pg_temp.visible_as('authenticated', '00000000-0000-0000-0000-000000000008'),
  ARRAY['t_followers', 't_public'], 'GMが決まっていなければ、作成者のフォロワーが読める');

-- 参加者側から埋め込んでも、読めないセッションは出てこない
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000006","role":"authenticated"}', true)
  || set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000006', true)
  AS claims \gset
SELECT is(
  (SELECT count(*)::int FROM public.session_participants sp
    JOIN public.game_sessions gs ON gs.game_session_id = sp.session_id
    WHERE sp.session_id = 't_followers'),
  0, '他人は参加者の行からフォロワー限定のセッションを結合できない');
SELECT lives_ok(
  $$ SELECT count(*) FROM public.game_schedule_time_blocks $$,
  '日程ブロックのポリシーから引いても RLS が循環しない');
RESET role;

SELECT * FROM finish();
ROLLBACK;
