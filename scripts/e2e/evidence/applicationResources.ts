import type { FixtureResource } from '../../../e2e/fixtures/fixtureSchema';

/** 参加申請の fixture の journal にあってよい資源の種類。統合と isolated の照合で共有する。 */
export const APPLICATION_RESOURCE_KINDS: ReadonlySet<FixtureResource['kind']> =
  new Set([
    'auth-user',
    'users',
    'scenarios',
    'game_sessions',
    'session_participants',
    // 申請と承認の操作でトリガーが作る。件数は数えない。
    'notifications',
  ]);
