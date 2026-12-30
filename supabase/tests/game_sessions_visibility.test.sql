-- game_sessions の公開範囲（0034）: 誰がフォロワー限定のセッションを読めるか
BEGIN;
\ir helpers/actors.psql
SELECT plan(12);

SELECT pg_temp.add_users(
  't_owner', 't_keeper', 't_player', 't_pending', 't_withdrawn', 't_stranger', 't_keeper_fan', 't_owner_fan'
);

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

CREATE FUNCTION pg_temp.visible_as(p_actor text) RETURNS text[] LANGUAGE sql AS $$
  SELECT pg_temp.values_as(p_actor, 'SELECT game_session_id FROM game_sessions')
$$;

SELECT is(pg_temp.visible_as('anon'), ARRAY['t_public'],
  '未ログインは全体公開だけ読める');
SELECT is(pg_temp.visible_as('t_stranger'),
  ARRAY['t_public'], '作成者・GM・参加者でない人は全体公開だけ読める');
SELECT is(pg_temp.visible_as('t_owner'),
  ARRAY['t_followers', 't_public'], '作成者はフォロワー限定も読める');
SELECT is(pg_temp.visible_as('t_keeper'),
  ARRAY['t_followers', 't_public'], 'GMはフォロワー限定も読める');
SELECT is(pg_temp.visible_as('t_player'),
  ARRAY['t_followers', 't_public'], '確定した参加者はフォロワー限定も読める');
SELECT is(pg_temp.visible_as('t_pending'),
  ARRAY['t_followers', 't_public'], '申請中の参加者はフォロワー限定も読める');
SELECT is(pg_temp.visible_as('t_withdrawn'),
  ARRAY['t_public'], '参加をやめた人はフォロワー限定を読めない');
SELECT is(pg_temp.visible_as('t_keeper_fan'),
  ARRAY['t_followers', 't_public'], 'GMのフォロワーはフォロワー限定も読める');
SELECT is(pg_temp.visible_as('t_owner_fan'),
  ARRAY['t_public'], 'GMがいるセッションでは、作成者のフォロワーは読めない');
UPDATE public.game_sessions SET keeper_id = NULL WHERE game_session_id = 't_followers';
SELECT is(pg_temp.visible_as('t_owner_fan'),
  ARRAY['t_followers', 't_public'], 'GMが決まっていなければ、作成者のフォロワーが読める');

-- 参加者側から埋め込んでも、読めないセッションは出てこない
SELECT is(
  pg_temp.values_as('t_stranger', $$
    SELECT count(*) FROM session_participants sp
    JOIN game_sessions gs ON gs.game_session_id = sp.session_id
    WHERE sp.session_id = 't_followers'
  $$),
  '{0}', '他人は参加者の行からフォロワー限定のセッションを結合できない');
SELECT is(
  pg_temp.error_as('t_stranger', 'SELECT count(*) FROM game_schedule_time_blocks'),
  NULL, '日程ブロックのポリシーから引いても RLS が循環しない');

SELECT * FROM finish();
ROLLBACK;
