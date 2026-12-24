-- search_scenarios の実行計画を、呼び出すたびに引数の値で作る。
--
-- 未ログイン（anon）は user_scenario_preferences を読む権限を持たない。引数の値で計画を作ると、
-- 分類を指定しない検索では、この表を読む部分が計画から消えるので失敗しない。
-- 同じ接続で6回目以降の呼び出しは、値によらない共通の計画に切り替わることがあり、その計画には
-- 表を読む部分が残るため、"permission denied for table user_scenario_preferences" で失敗していた。
-- シナリオの件数が少ないときに起きる。
--
-- あとで CREATE OR REPLACE FUNCTION で作り直すと、この設定は消える。作り直すときは同じ SET を付ける。
ALTER FUNCTION public.search_scenarios(
  TEXT[], TEXT[], TEXT[], TEXT[], TEXT, TEXT[], TEXT, TEXT[],
  INTEGER, INTEGER, INTEGER, INTEGER, TEXT, TEXT[]
) SET plan_cache_mode = 'force_custom_plan';
