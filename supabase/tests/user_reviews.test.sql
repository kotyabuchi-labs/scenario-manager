-- レビューの保存: 書ける人・1人1件・評価の範囲・プレイ済みと一緒の保存・セッションの削除
BEGIN;
\ir helpers/actors.psql
SELECT plan(45);

SELECT pg_temp.add_users('t_keeper', 't_player', 't_outsider', 't_moderator');
UPDATE public.users SET role = 'MODERATOR' WHERE user_id = 't_moderator';
INSERT INTO public.scenarios (scenario_id, name, scenario_system_id)
VALUES
  ('first', '一つ目', '00000000000000000000000001'),
  ('second', '二つ目', '00000000000000000000000001'),
  ('unreviewed', 'まだ書いていない', '00000000000000000000000001');
INSERT INTO public.game_sessions (game_session_id, session_name, scenario_id, created_by_id, session_phase)
VALUES
  ('removed', '消す卓', 'first', 't_keeper', 'COMPLETED'),
  ('kept', '残す卓', 'first', 't_keeper', 'COMPLETED');
INSERT INTO public.user_reviews
  (user_review_id, scenario_id, user_id, session_id, rating, open_comment, spoiler_comment)
VALUES
  ('player_1', 'first', 't_player', 'removed', 4, '元の感想', '結末の感想'),
  ('keeper_1', 'first', 't_keeper', 'kept', 5, NULL, NULL),
  ('player_2', 'second', 't_player', NULL, 3, NULL, NULL);
INSERT INTO public.user_scenario_preferences
  (scenario_id, user_id, is_like, is_played, is_watched, can_keeper, had_scenario)
VALUES
  ('first', 't_player', true, false, false, false, false),
  ('unreviewed', 't_player', true, false, false, false, false);

-- 拒否されたあとに何も変わっていないことを、ほかの利用者の行も含めて確かめるための写し
CREATE TEMP TABLE reviews_before AS SELECT * FROM public.user_reviews;
CREATE TEMP TABLE preferences_before AS SELECT * FROM public.user_scenario_preferences;
CREATE FUNCTION pg_temp.is_unchanged(p_description text) RETURNS SETOF text LANGUAGE sql AS $$
  SELECT set_eq('TABLE public.user_reviews', 'TABLE reviews_before', p_description || '（レビュー）')
  UNION ALL
  SELECT set_eq('TABLE public.user_scenario_preferences', 'TABLE preferences_before', p_description || '（プレイ済みなどの記録）')
$$;

-- 書ける人
SELECT is(
  pg_temp.error_as('anon', $$ INSERT INTO user_reviews (user_review_id, scenario_id, user_id) VALUES ('new', 'unreviewed', 't_outsider') $$),
  '42501', '未ログインでは投稿できない'
);
SELECT is(
  pg_temp.error_as('anon', $$ SELECT create_review('new', 'unreviewed', true) $$),
  '42501', '未ログインでは投稿の関数を呼べない'
);
SELECT is(
  pg_temp.error_as('t_outsider', $$ INSERT INTO user_reviews (user_review_id, scenario_id, user_id) VALUES ('new', 'unreviewed', 't_keeper') $$),
  '42501', 'ほかの利用者を名乗って投稿できない'
);
-- 行が見えない更新と削除は、エラーにならずに何も変えない
SELECT is(
  pg_temp.error_as(actor, statement),
  NULL, actor || ' の、ほかの利用者のレビューへの ' || statement || ' は、どの行にも当たらない'
) FROM unnest(ARRAY['t_outsider', 't_moderator']) AS actor,
  unnest(ARRAY[
    $$UPDATE user_reviews SET open_comment = '書き換え' WHERE user_review_id = 'player_1'$$,
    $$DELETE FROM user_reviews WHERE user_review_id = 'player_1'$$
  ]) AS statement;
-- セッションに紐づいたレビューは別の規則でも拒否されるので、紐づいていないもので確かめる
SELECT is(
  pg_temp.error_as('t_player', $$ UPDATE user_reviews SET user_id = 't_outsider' WHERE user_review_id = 'player_2' $$),
  '42501', '自分のレビューを、ほかの利用者のものに付け替えられない'
);
SELECT pg_temp.is_unchanged('書けない人の操作は何も変えない');

-- 1人1件。RLS を通らない接続からも守る
CREATE TEMP TABLE writers (actor text);
INSERT INTO writers VALUES ('t_player'), ('service_role');
SELECT is(
  pg_temp.error_as(actor, $$ INSERT INTO user_reviews (user_review_id, scenario_id, user_id) VALUES ('new', 'first', 't_player') $$),
  '23505', actor || ' は、同じシナリオに2件目を投稿できない'
) FROM writers;
SELECT is(
  pg_temp.error_as(actor, $$ UPDATE user_reviews SET scenario_id = 'first' WHERE user_review_id = 'player_2' $$),
  '23505', actor || ' は、ほかのシナリオのレビューを付け替えて2件にできない'
) FROM writers;
SELECT is(
  pg_temp.error_as('t_player', $$ SELECT create_review('new', 'first', true, p_rating => 1) $$),
  '23505', '投稿済みのシナリオには、プレイ済みにして投稿できない'
);
SELECT pg_temp.is_unchanged('2件目を拒否したら、プレイ済みも付けない');

-- 評価の範囲
CREATE TEMP TABLE ratings (rating text, code text);
INSERT INTO ratings VALUES ('0', '23514'), ('6', '23514'), ('-1', '23514'), ('3.5', '22P02');
SELECT is(
  pg_temp.error_as(actor, format(
    'INSERT INTO user_reviews (user_review_id, scenario_id, user_id, rating) VALUES (''new'', ''unreviewed'', ''t_player'', %L)', rating
  )),
  code, actor || ' は、評価 ' || rating || ' で投稿できない'
) FROM writers, ratings;
SELECT is(
  pg_temp.error_as(actor, format('UPDATE user_reviews SET rating = %L WHERE user_review_id = ''player_1''', rating)),
  code, actor || ' は、評価を ' || rating || ' に変えられない'
) FROM writers, ratings;
SELECT pg_temp.is_unchanged('範囲外の評価は保存されない');
SELECT is(
  pg_temp.error_as('t_player', format('UPDATE user_reviews SET rating = %L WHERE user_review_id = ''player_1''', rating)),
  NULL, '評価を ' || coalesce(rating, 'なし') || ' に変えられる'
) FROM unnest(ARRAY['1', '5', NULL, '4']) AS rating;

-- プレイ済みの記録だけが失敗する状態を作る。アプリの接続からは作れない
CREATE FUNCTION pg_temp.refuse_played() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'プレイ済みを記録できない' USING ERRCODE = 'TPLAY';
END;
$$;
CREATE TRIGGER refuse_played BEFORE INSERT OR UPDATE ON public.user_scenario_preferences
  FOR EACH ROW WHEN (NEW.is_played) EXECUTE FUNCTION pg_temp.refuse_played();
SELECT is(
  pg_temp.error_as('t_player', $$ SELECT create_review('new', 'unreviewed', true, p_rating => 4) $$),
  'TPLAY', 'プレイ済みを記録できないと、「プレイ済みにして投稿」は失敗する'
);
SELECT pg_temp.is_unchanged('プレイ済みを記録できないときは、レビューも保存しない');
DROP TRIGGER refuse_played ON public.user_scenario_preferences;
SELECT is(
  pg_temp.error_as('t_player', $$ SELECT create_review('new', 'unreviewed', true, p_rating => 4) $$),
  NULL, 'プレイ済みを記録できれば、同じ投稿が通る'
);
SELECT results_eq(
  $$ SELECT r.rating, p.is_played, p.is_like FROM public.user_reviews r
     JOIN public.user_scenario_preferences p USING (scenario_id, user_id) WHERE r.user_review_id = 'new' $$,
  $$ VALUES (4, true, true) $$, 'レビューとプレイ済みが両方保存され、お気に入りは変わらない'
);

-- セッションの削除
CREATE TEMP TABLE reviews_after_removal AS
SELECT r.* FROM public.user_reviews r;
UPDATE reviews_after_removal SET session_id = NULL WHERE session_id = 'removed';
DELETE FROM public.game_sessions WHERE game_session_id = 'removed';
SELECT set_eq(
  'TABLE public.user_reviews', 'TABLE reviews_after_removal',
  'セッションを削除しても、レビューは残り、紐づけだけが外れる'
);

SELECT * FROM finish();
ROLLBACK;
