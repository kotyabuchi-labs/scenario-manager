import { isNil } from 'ramda';

import { scenarioCreateCase } from '../scenarioCreateIsolatedPolicy';

import type { FixtureResource } from '../../../e2e/fixtures/fixtureSchema';

const CREATE_KINDS = new Set<FixtureResource['kind']>([
  'auth-user',
  'users',
  'tags',
  'scenarios',
  'scenario_tags',
]);

/**
 * 登録画面の isolated の journal を照合する。シナリオとタグが、case の決まりと同じ数だけあること。
 * 利用者は1人だけなので、登録した人の照合は journal の参照の検査（fixtureManifestSchema）で足りる。
 */
export const checkScenarioCreateJournal = (
  input: {
    caseId: string;
    resources: readonly { resource: FixtureResource }[];
  },
  add: (code: string) => void,
) => {
  const definition = scenarioCreateCase(input.caseId);
  const resources = input.resources.map(({ resource }) => resource);
  const count = (kind: FixtureResource['kind']) =>
    resources.filter((resource) => resource.kind === kind).length;
  if (
    isNil(definition) ||
    resources.some(({ kind }) => !CREATE_KINDS.has(kind)) ||
    count('tags') !== 1 ||
    count('scenarios') !== definition.scenarios ||
    count('scenario_tags') !== definition.tags
  )
    add('SCENARIO_CREATE_RESOURCES_MISMATCH');
};
