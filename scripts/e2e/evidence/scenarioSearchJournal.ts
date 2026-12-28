import { isNil } from 'ramda';

import {
  SCENARIO_SEARCH_USER_KINDS,
  scenarioSearchBindings,
} from '../scenarioSearchIntegrationPolicy';
import { checkActorRoster } from './actorRoster';

import { isDeepStrictEqual } from 'node:util';

import type {
  FixtureActor,
  FixtureResource,
} from '../../../e2e/fixtures/fixtureSchema';

// シナリオ検索fixtureのjournalにあってよい資源の種類。ほかの種類は拒否する。
const RESOURCE_KINDS = new Set<FixtureResource['kind']>([
  'auth-user',
  'users',
  'scenarios',
  'tags',
  'scenario_tags',
  'user_scenario_preferences',
  'game_sessions',
  'session_participants',
  'session_links',
  'game_schedule_time_blocks',
  'session_availability_time_blocks',
  'user_reviews',
  'video_links',
  'user_follows',
  // 参加の辞退などの操作でトリガーが作る。件数は数えない。
  'notifications',
]);

/** シナリオ検索fixtureのactorとjournalの資源を、caseの表と照合する。 */
export const checkScenarioSearchJournal = (
  input: {
    claim: { caseId: string; variant: string };
    actorBindings: readonly { role: string; actor: string }[];
    actors: readonly FixtureActor[];
    resources: readonly { resource: FixtureResource }[];
  },
  add: (code: string) => void,
) => {
  const bindings = scenarioSearchBindings(input.claim);
  if (isNil(bindings) || !isDeepStrictEqual(input.actorBindings, bindings))
    add('ACTOR_BINDINGS_MISMATCH');

  const resources = input.resources.map(({ resource }) => resource);
  checkActorRoster(input.actors, resources, SCENARIO_SEARCH_USER_KINDS, add);

  const count = (kind: FixtureResource['kind']) =>
    resources.filter((resource) => resource.kind === kind).length;
  const creator = input.actors.find(({ kind }) => kind === 'creator-only');
  if (
    resources.some(({ kind }) => !RESOURCE_KINDS.has(kind)) ||
    count('auth-user') !== SCENARIO_SEARCH_USER_KINDS.length ||
    count('users') !== SCENARIO_SEARCH_USER_KINDS.length ||
    // 結果が空でも成り立つ検査にしないため、検索の対象を必ず持つ。
    count('scenarios') === 0 ||
    resources.some(
      (resource) =>
        (resource.kind === 'scenarios' || resource.kind === 'game_sessions') &&
        (creator?.kind !== 'creator-only' ||
          resource.createdBy !== creator.appUserId),
    )
  )
    add('FIXTURE_RESOURCES_MISMATCH');
};
