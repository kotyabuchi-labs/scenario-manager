-- プレイ動画: 登録できる人・登録できる動画・削除できる人
BEGIN;
\ir helpers/actors.psql
SELECT plan(45);

SELECT pg_temp.add_users('t_creator', 't_keeper', 't_player', 't_spectator', 't_pending', 't_withdrawn', 't_outsider');
INSERT INTO public.scenarios (scenario_id, name, scenario_system_id)
VALUES
  ('first', '一つ目', '00000000000000000000000001'),
  ('second', '二つ目', '00000000000000000000000001');
INSERT INTO public.game_sessions (game_session_id, session_name, scenario_id, created_by_id, keeper_id, session_phase)
VALUES
  ('completed', '終わった卓', 'first', 't_creator', 't_keeper', 'COMPLETED'),
  ('running', '進行中の卓', 'first', 't_creator', 't_keeper', 'IN_PROGRESS');
INSERT INTO public.session_participants (session_id, user_id, participant_type, participant_status)
SELECT session_id, user_id, participant_type::participant_type, participant_status::participant_status
FROM (VALUES ('completed'), ('running')) AS sessions (session_id),
  (VALUES
    ('t_player', 'PLAYER', 'CONFIRMED'),
    ('t_spectator', 'SPECTATOR', 'CONFIRMED'),
    ('t_pending', 'PLAYER', 'PENDING'),
    ('t_withdrawn', 'PLAYER', 'WITHDRAWN')
  ) AS participants (user_id, participant_type, participant_status);
INSERT INTO public.video_links (video_link_id, scenario_id, session_id, created_by_id, video_url, title)
VALUES ('saved', 'first', 'completed', 't_player', 'https://www.youtube.com/watch?v=saved000000', '登録済み');

-- 既定では、終わった卓に、自分の名前で、まだ無い動画を登録する文
CREATE FUNCTION pg_temp.insert_video(
  p_created_by text,
  p_url text DEFAULT 'https://www.youtube.com/watch?v=new00000000',
  p_title text DEFAULT '新しい動画',
  p_session text DEFAULT 'completed',
  p_scenario text DEFAULT 'first'
) RETURNS text
LANGUAGE sql AS $$
  SELECT format(
    'INSERT INTO video_links (video_link_id, scenario_id, session_id, created_by_id, video_url, title) VALUES (%L, %L, %L, %L, %L, %L)',
    'new', p_scenario, p_session, p_created_by, p_url, p_title
  )
$$;
CREATE TEMP TABLE before_change AS SELECT * FROM public.video_links;
CREATE FUNCTION pg_temp.is_unchanged(p_name text) RETURNS text
LANGUAGE sql AS $$
  SELECT set_eq('SELECT * FROM public.video_links', 'SELECT * FROM before_change', p_name)
$$;

-- 登録できる人。登録した本人が消せることも、続けて確かめる
CREATE FUNCTION pg_temp.can_register_and_delete(p_actor text) RETURNS SETOF text
LANGUAGE plpgsql AS $$
BEGIN
  RETURN NEXT is(pg_temp.error_as(p_actor, pg_temp.insert_video(p_actor)), NULL, p_actor || ' は登録できる');
  RETURN NEXT is(
    (SELECT created_by_id::text FROM public.video_links WHERE video_link_id = 'new'), p_actor,
    p_actor || ' の動画として保存される'
  );
  PERFORM pg_temp.error_as(p_actor, $q$ DELETE FROM video_links WHERE video_link_id = 'new' $q$);
  RETURN NEXT pg_temp.is_unchanged(p_actor || ' は、自分の動画だけを削除できる');
END;
$$;
SELECT pg_temp.can_register_and_delete(actor)
FROM unnest(ARRAY['t_creator', 't_keeper', 't_player', 't_spectator']) AS actor;

-- 登録できない人
SELECT is(
  pg_temp.error_as(actor, pg_temp.insert_video(actor)),
  '42501', actor || ' は登録できない'
) FROM unnest(ARRAY['t_pending', 't_withdrawn', 't_outsider']) AS actor;
SELECT is(pg_temp.error_as('anon', pg_temp.insert_video('t_player')), '42501', '未ログインでは登録できない');
SELECT is(
  pg_temp.error_as('t_player', pg_temp.insert_video('t_spectator')),
  '42501', 'ほかの関係者を登録した人にできない'
);
SELECT is(
  pg_temp.error_as(actor, pg_temp.insert_video(actor, p_session => 'running')),
  '42501', actor || ' も、完了していないセッションには登録できない'
) FROM unnest(ARRAY['t_creator', 't_player']) AS actor;
SELECT is(
  pg_temp.error_as('t_player', pg_temp.insert_video('t_player', p_scenario => 'second')),
  '42501', 'セッションと違うシナリオには登録できない'
);
SELECT is(
  pg_temp.error_as('t_player', $$
    INSERT INTO video_links (video_link_id, scenario_id, session_id, created_by_id, video_url, title, created_at)
    VALUES ('new', 'first', 'completed', 't_player', 'https://www.youtube.com/watch?v=new00000000', '新しい動画', '2030-01-01')
  $$),
  '42501', '登録した日時は決められない'
);

-- 書き換えと、ほかの人の動画の削除
SELECT is(
  pg_temp.error_as(actor, $$ UPDATE video_links SET title = '書き換え' WHERE video_link_id = 'saved' $$),
  '42501', actor || ' は動画の内容を書き換えられない'
) FROM unnest(ARRAY['t_player', 't_keeper', 'anon']) AS actor;
SELECT is(
  pg_temp.error_as('anon', $$ DELETE FROM video_links WHERE video_link_id = 'saved' $$),
  '42501', '未ログインでは削除できない'
);
SELECT is(
  pg_temp.error_as(actor, $$ DELETE FROM video_links WHERE video_link_id = 'saved' $$),
  NULL, actor || ' の、ほかの人の動画の削除は、どの行にも当たらない'
) FROM unnest(ARRAY['t_creator', 't_keeper', 't_outsider']) AS actor;
SELECT pg_temp.is_unchanged('できない操作は何も変えない');

-- 動画の形は、RLS を通らない接続からも守る
SELECT is(
  pg_temp.error_as('service_role', pg_temp.insert_video('t_player', p_url => url)),
  '23514', url || ' は保存できない'
) FROM unnest(ARRAY[
  'https://youtu.be/new00000000',
  'https://www.youtube.com/watch?v=new00000000&t=10',
  'https://www.youtube.com/watch?v=short',
  'https://www.youtube.com/playlist?list=PL0000000000',
  'http://www.youtube.com/watch?v=new00000000',
  'https://www.youtube.com.example.com/watch?v=new00000000',
  'https://www.nicovideo.jp/watch/9',
  'https://www.nicovideo.jp/watch/sm09',
  'https://www.nicovideo.jp/watch/sm9?from=10',
  'https://example.com/https://www.nicovideo.jp/watch/sm9',
  E'https://www.nicovideo.jp/watch/sm9\n'
]) AS url;
SELECT is(
  pg_temp.error_as('service_role', pg_temp.insert_video('t_player', p_url => 'https://www.youtube.com/watch?v=saved000000')),
  '23505', '同じ動画は2件目を保存できない'
);
SELECT is(
  pg_temp.error_as('service_role', pg_temp.insert_video('t_player', p_title => title)),
  '23514', '長さ ' || char_length(title) || ' の題名は保存できない'
) FROM unnest(ARRAY['', '  ', repeat('あ', 101)]) AS title;
SELECT is(
  pg_temp.error_as('service_role', pg_temp.insert_video('t_player', p_url => 'https://www.nicovideo.jp/watch/sm9', p_title => repeat('あ', 100))),
  NULL, 'ニコニコ動画と100文字の題名は保存できる'
);

SELECT * FROM finish();
ROLLBACK;
