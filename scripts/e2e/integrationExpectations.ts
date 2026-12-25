import { isNil } from 'ramda';

import {
  APPLICATION_VARIANT_ACTORS,
  applicationIntegrationActor,
} from './applicationIntegrationPolicy';
import { bindDiscovery } from './discoveryBindings';
import {
  integrationCollectionSchema,
  integrationExpectationSchema,
} from './integrationSchema';
import {
  NOTIFICATION_CASES,
  notificationCaseDefinition,
  notificationIntegrationBindings,
} from './notificationIntegrationPolicy';
import {
  SCENARIO_SEARCH_CASES,
  scenarioSearchBindings,
} from './scenarioSearchIntegrationPolicy';
import { readTestTags } from './testTags';

import { isDeepStrictEqual } from 'node:util';

import type { Ledger } from '../../e2e/ledger/schema';
import type { IntegrationExpectation } from './integrationSchema';

// 日程の fixture を使う case と variant。ほかの fixture は、それぞれの方針の表が同じ役目を持つ。
const SCHEDULE_VARIANTS = {
  'schedule-action-allow': ['creator-only', 'keeper-only'],
  'schedule-action-deny': ['anonymous', 'outsider', 'phase-recruiting'],
  'schedule-action-invalid': ['empty', 'reversed', 'off-grid', 'overlap'],
  'schedule-rpc-allow': ['creator-only', 'keeper-only'],
  'schedule-rpc-deny': ['anonymous', 'outsider', 'actor-mismatch'],
  'schedule-rpc-atomic': ['creator-atomic-failure', 'keeper-atomic-failure'],
  'schedule-calendar-missing-user': ['creator-only'],
  'schedule-calendar-user-sessions': ['creator-only'],
  'schedule-calendar-summary': ['creator-only'],
  'schedule-calendar-unconfirmed': ['creator-only'],
  'scenario-favorite-persist': ['confirmed-player'],
  'scenario-played-persist': ['confirmed-player'],
  'scenario-preference-deny': ['anonymous'],
  'scenario-preference-unknown-scenario': ['confirmed-player'],
};

const variantKeys = <T extends object>(
  table: Readonly<Record<string, T>>,
  variantsOf: (row: T) => object = (row) => row,
) =>
  Object.fromEntries(
    Object.entries(table).map(([caseId, row]) => [
      caseId,
      Object.keys(variantsOf(row)),
    ]),
  );

/**
 * 統合テストが必ず持つ case と variant の組。台帳と実登録がこれと過不足なく一致することを確かめる。
 * 件数ではなく名前で比べるので、別々に case を足した PR どうしが同じ行を書き換えずに済む。
 * 表・台帳・テストをそろって減らす変更は、台帳の比較元との照合（policy.ts の CASE_REMOVED など）が、理由の記録が無ければ止める。
 */
export const REQUIRED_INTEGRATION_VARIANTS: Readonly<
  Record<string, readonly string[]>
> = {
  ...SCHEDULE_VARIANTS,
  ...variantKeys(APPLICATION_VARIANT_ACTORS),
  ...variantKeys(NOTIFICATION_CASES, ({ operators }) => operators),
  ...variantKeys(SCENARIO_SEARCH_CASES),
};

/** case の ID から、使うべき fixture の種類を決める。 */
const integrationFixtureOf = (caseId: string) => {
  if (Object.hasOwn(APPLICATION_VARIANT_ACTORS, caseId))
    return 'session-application';
  if (!isNil(notificationCaseDefinition(caseId))) return 'notification';
  if (Object.hasOwn(SCENARIO_SEARCH_CASES, caseId)) return 'scenario-search';
  return 'schedule';
};

/** case ごとの表が決める、variant の役割と actor の組を返す。日程の case は表を持たない。 */
const policyBindings = (
  fixture: Exclude<ReturnType<typeof integrationFixtureOf>, 'schedule'>,
  claim: { caseId: string; variant: string },
) => {
  switch (fixture) {
    case 'session-application': {
      // 申請の表は操作する actor を1人だけ持つ。通知の表は役割の組も持てる
      const actor = applicationIntegrationActor(claim);
      return isNil(actor) ? undefined : [{ role: 'operator', actor }];
    }
    case 'notification':
      return notificationIntegrationBindings(claim);
    case 'scenario-search':
      return scenarioSearchBindings(claim);
  }
};

/** 他runnerの不足を混ぜず、integrationの契約・case・例外を同じ条件で切り出す。 */
export const scopeIntegrationLedger = (ledger: Ledger): Ledger => ({
  ...ledger,
  scenarios: ledger.scenarios
    .map((scenario) => ({
      ...scenario,
      cases: scenario.cases.filter(
        (item) =>
          item.layer === 'integration' &&
          item.executions.some(({ profile }) => profile === 'integration'),
      ),
    }))
    .filter(({ cases }) => cases.length > 0),
  contracts: ledger.contracts
    .map((contract) => ({
      ...contract,
      requirements: contract.requirements
        .map((requirement) => ({
          ...requirement,
          executions: requirement.executions.filter(
            ({ profile }) => profile === 'integration',
          ),
        }))
        .filter(({ executions }) => executions.length > 0),
    }))
    .filter(({ requirements }) => requirements.length > 0),
  exceptions: ledger.exceptions.filter(
    ({ deficiency }) => deficiency.profile === 'integration',
  ),
});

/** 標準runnerの収集位置・optionsと台帳を一対一照合し、実行前の必要集合を固定する。 */
export const createIntegrationExpectations = (
  ledger: Ledger,
  input: unknown,
): IntegrationExpectation[] => {
  const collection = integrationCollectionSchema.parse(input);
  const { discovery, runner, registrations: sidecars } = collection;
  const project = discovery.projects[0];
  if (
    collection.config !== 'vitest.integration.collect.config.ts' ||
    runner.pool !== 'threads' ||
    runner.fileParallelism ||
    runner.maxWorkers !== 1 ||
    !runner.includeTaskLocation ||
    discovery.profile !== 'integration' ||
    discovery.errors.length > 0 ||
    discovery.projects.length !== 1 ||
    isNil(project) ||
    project.name !== 'integration' ||
    project.repeatEach !== 1 ||
    project.dependencies.length !== 0
  )
    throw new Error('integrationの収集設定が一致しません。');
  const scoped = scopeIntegrationLedger(ledger);
  const { registrations, issues } = bindDiscovery(scoped, [discovery]);
  if (issues.length > 0)
    throw new Error('integrationの台帳と登録が一致しません。');
  const expected: IntegrationExpectation[] = [];
  for (const item of scoped.scenarios.flatMap(({ cases }) => cases)) {
    if (item.status !== 'implemented') continue;
    const fixture = integrationFixtureOf(item.caseId);
    if (item.fixture !== fixture)
      throw new Error('integrationのcaseとfixtureが一致しません。');
    for (const execution of item.executions) {
      if (
        execution.profile !== 'integration' ||
        execution.project !== 'integration' ||
        execution.runtime !== 'vitest-node' ||
        !execution.actorBindings.some(({ role }) => role === 'operator')
      )
        throw new Error('integrationの実行条件が不正です。');
      if (fixture !== 'schedule') {
        const bindings = policyBindings(fixture, {
          caseId: item.caseId,
          variant: execution.variant,
        });
        if (
          isNil(bindings) ||
          !isDeepStrictEqual(execution.actorBindings, bindings)
        )
          throw new Error(
            '申請・通知・シナリオ検索のintegrationのvariantと実行主体が一致しません。',
          );
      }
      for (const binding of item.testBindings) {
        const matches = registrations.filter(
          (entry) =>
            entry.caseId === item.caseId &&
            entry.binding === binding &&
            isDeepStrictEqual(entry.execution, execution),
        );
        const match = matches[0];
        const test = discovery.tests.find(
          ({ testId }) =>
            match?.testId === JSON.stringify(['integration', testId]),
        );
        const sides = sidecars.filter((row) => row.testId === test?.testId);
        const side = sides[0];
        if (
          matches.length !== 1 ||
          isNil(match) ||
          isNil(test) ||
          sides.length !== 1 ||
          isNil(side) ||
          match.repeatEach !== 1 ||
          test.repeatEachIndex !== 0 ||
          test.project !== 'integration' ||
          test.isSetup ||
          test.expectedStatus !== 'passed' ||
          test.annotations.some(({ type }) =>
            ['skip', 'fixme', 'fail', 'todo', 'only'].includes(type),
          ) ||
          side.options.mode !== 'run' ||
          side.options.fails ||
          side.options.concurrent ||
          side.options.retry !== 0 ||
          side.options.repeats !== 0 ||
          side.file !== test.file ||
          side.line !== test.line ||
          side.column !== test.column ||
          !isDeepStrictEqual(side.titlePath, test.titlePath)
        )
          throw new Error('integrationの登録が欠落・重複・実行不能です。');
        const claim = {
          caseId: item.caseId,
          variant: execution.variant,
          binding,
        };
        if (
          !isDeepStrictEqual(side.claim, claim) ||
          !isDeepStrictEqual(readTestTags(test.tags), claim)
        )
          throw new Error('integrationのclaimが一致しません。');
        expected.push(
          integrationExpectationSchema.parse({
            test,
            claim,
            options: side.options,
            actorBindings: execution.actorBindings,
            fixture: item.fixture,
            checks: item.checks,
          }),
        );
      }
    }
  }
  if (
    expected.length !== discovery.tests.length ||
    expected.length !== sidecars.length ||
    new Set(expected.map(({ test }) => test.testId)).size !== expected.length
  )
    throw new Error('integrationに未知・重複・planned登録があります。');
  for (const { claim } of expected)
    if (
      !Object.hasOwn(REQUIRED_INTEGRATION_VARIANTS, claim.caseId) ||
      !REQUIRED_INTEGRATION_VARIANTS[claim.caseId]?.includes(claim.variant) ||
      claim.binding !== 'main'
    )
      throw new Error('integrationの必須条件の表に無い登録があります。');
  for (const [caseId, variants] of Object.entries(
    REQUIRED_INTEGRATION_VARIANTS,
  ))
    for (const variant of variants)
      if (
        expected.filter(
          ({ claim }) => claim.caseId === caseId && claim.variant === variant,
        ).length !== 1
      )
        throw new Error('integrationの必須条件が不足しています。');
  return expected;
};
