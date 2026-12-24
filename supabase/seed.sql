-- 空の専用環境へ投入する合成master。実ユーザー・シナリオは取り込まない。
-- actorとケース固有データは各テストのfixtureが所有する。
-- 2件目以降は、システムを複数選ぶ検索の確認に使う。
INSERT INTO public.scenario_systems (system_id, name)
VALUES
  ('00000000000000000000000001', 'E2Eテストシステム'),
  ('00000000000000000000000002', 'E2EテストシステムB'),
  ('00000000000000000000000003', 'E2EテストシステムC')
ON CONFLICT (system_id) DO UPDATE SET name = EXCLUDED.name;
