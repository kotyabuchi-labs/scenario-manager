import { criterionFixture } from './criteria';
import { inventoryFixture } from './selection';

import type {
  CommonTarget,
  Execution,
  LedgerCase,
} from '../../../e2e/ledger/schema';
import type { CommonBase, CommonSources, CommonState } from '../commonCriteria';

export const HOME_API = 'api:src/app/api/home/route.ts#GET';
export const OTHER_API = 'api:src/app/api/other/route.ts#GET';
export const OPEN_BUTTON = 'surface:open-dialog';
export const SAVE_BUTTON = 'surface:save';
export const API_CRITERION = 'common.error.api-unavailable';
export const OPERATION_CRITERION = 'common.error.pending-submit';
export const READ_AUTHORIZATION = 'common.error.visibility-unknown';

/** 共通要件が1件も無い一時リポジトリの収集結果。 */
export const emptyCommonState = (): CommonState => ({
  requirements: [],
  inventory: inventoryFixture(),
  ledger: {
    schemaVersion: 1,
    profiles: [],
    fixtures: [],
    contracts: [],
    scenarios: [],
    executionGroups: [],
    exceptions: [],
  },
  ...emptyCommonSources(),
});

/** 静的検査の状態のうち、共通要件に固有の部分。 */
export const emptyCommonSources = (): CommonSources => ({
  registrations: [],
  targets: [],
  units: [],
});

/** 共通要件が1件も無い一時リポジトリの静的証跡。 */
export const emptyCommonCoverage = () => ({
  rows: [],
  pending: { schemaVersion: 1 as const, targets: {} },
  narrowed: [],
});

export const noCommonBase = (): CommonBase => ({
  requirements: [],
  targets: [],
  pending: undefined,
});

const execution = (variant: string): Execution => ({
  profile: 'integration',
  project: '',
  runtime: 'vitest-node',
  variant,
  actorBindings: [],
});

/** 2つの API と、開くだけ・保存するの2つの画面操作に、共通要件が3件ある状態。 */
export const commonStateFixture = (): CommonState => {
  const state = emptyCommonState();
  state.requirements.push(
    criterionFixture({
      id: API_CRITERION,
      kind: 'constraint',
      scope: ['http-api'],
    }),
    criterionFixture({ id: OPERATION_CRITERION, scope: ['screen-operation'] }),
  );
  for (const id of [HOME_API, OTHER_API])
    state.inventory.nodes.push({
      id,
      kind: 'api',
      source: { file: id.slice(4).split('#')[0] ?? '', line: 1, column: 1 },
      slots: [],
    });
  const binding = (
    id: string,
    resolution: CommonState['inventory']['surfaceAnalysis']['bindings'][number]['branches'][number]['resolution'],
  ) =>
    state.inventory.surfaceAnalysis.bindings.push({
      id,
      siteId: `site:${id}`,
      entry: { kind: 'product', id: 'page:src/app/home/page.tsx' },
      mountSiteIds: [],
      branches: [{ role: 'handler', flow: [], resolution }],
      bindingDigest: 'a'.repeat(64),
    });
  binding(OPEN_BUTTON, { kind: 'local' });
  binding(SAVE_BUTTON, {
    kind: 'resolved',
    targetIds: ['action:src/app/home/actions.ts#save'],
  });
  state.targets.push(
    { target: HOME_API, criteria: [{ id: API_CRITERION, conditions: [] }] },
    { target: OTHER_API, criteria: [{ id: API_CRITERION, conditions: [] }] },
    {
      target: OPEN_BUTTON,
      exempt: { reason: '開くだけ', reference: 'src/app/home/page.tsx' },
    },
    {
      target: SAVE_BUTTON,
      criteria: [{ id: OPERATION_CRITERION, conditions: [] }],
    },
  );
  return state;
};

/** 指定した対象を確かめる、実行登録済みの統合テストの case を足す。 */
export const addIntegrationCase = (
  state: CommonState,
  caseId: string,
  target: string,
  variants: string[],
) => {
  const executions = variants.map(execution);
  const item: LedgerCase = {
    caseId,
    title: caseId,
    status: 'implemented',
    layer: 'integration',
    fixture: 'api',
    roles: [],
    checks: [{ target, aspect: 'response', layer: 'integration' }],
    executions,
    testBindings: ['main'],
  };
  state.ledger.scenarios.push({
    scenarioId: `${caseId}-scenario`,
    title: caseId,
    cases: [item],
  });
  for (const registered of executions)
    state.registrations.push({
      testId: `${caseId}-${registered.variant}`,
      caseId,
      binding: 'main',
      layer: 'integration',
      execution: registered,
      repeatEach: 1,
      repeatEachIndex: 0,
    });
  return item;
};

type AppliedTarget = Extract<CommonTarget, { criteria: unknown }>;
type AppliedCriterion = Extract<
  AppliedTarget['criteria'][number],
  { conditions: unknown }
>;

/** 指定した対象の判定を、1件の要件と条件に置き換える。 */
export const applyConditions = (
  state: CommonState,
  target: string,
  id: string,
  conditions: Record<
    string,
    AppliedCriterion['conditions'][number]['evidence']
  >,
) => {
  state.targets = [
    ...state.targets.filter((entry) => entry.target !== target),
    {
      target,
      criteria: [
        {
          id,
          conditions: Object.entries(conditions).map(([key, evidence]) => ({
            id: key,
            expectation: key,
            evidence,
          })),
        },
      ],
    },
  ];
};
