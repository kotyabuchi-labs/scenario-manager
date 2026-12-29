import { isNil } from 'ramda';

import { sharedSeedProjectSchema } from '../../e2e/fixtures/sharedSeedSchema';
import {
  type CiPartitionManifest,
  type CiShardId,
  type CiWorkflow,
  ciPartitionManifestSchema,
  ciShardIdSchema,
} from './ciPartitionSchema';
import {
  APP_SMOKE_CASE,
  APP_SMOKE_FILE,
  appSmokeKeys,
  type CiSmokeReference,
  digestAppSmokeKeys,
  smokeControlAnnotations,
} from './ciSmokeReference';
import { projectSelection } from './projectSelection';
import {
  type SelectionDecision,
  type SelectionReason,
  selectionDecisionSchema,
  selectionReason,
} from './selectionSchema';
import { registrationKey } from './testRegistrationDiscovery';
import { digestVerificationPlan } from './verificationPlanDigest';

import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import type { Ledger } from '../../e2e/ledger/schema';
import type { GithubEventPolicy } from './githubEventSchema';
import type { TestRegistrations } from './testRegistrations';
import type { VerificationPlan } from './verificationSchema';

const SMOKE_CASE = 'scenario-search-reset';

type LedgerInputs = {
  ledger: Ledger;
  registrations: TestRegistrations;
  smokeReference?: CiSmokeReference;
};

type PartitionInput = LedgerInputs & {
  workflow: CiWorkflow;
  eventPolicy: GithubEventPolicy;
  snapshotDigest: string;
  inputsDigest: string;
  fullCollectionDigest: string;
  fullPlan: VerificationPlan;
  changeDecision: SelectionDecision | null;
  runnerSelectionFallback?: CiPartitionManifest['runnerSelectionFallback'];
};

const digest = (value: unknown) =>
  createHash('sha256')
    .update(`${JSON.stringify(value)}\n`)
    .digest('hex');

export const digestCiPartitionManifest = (value: CiPartitionManifest) =>
  digest(ciPartitionManifestSchema.parse(value));

/** 全guard付き収集とVitest sidecarを、job間で同じ順序のまま照合する。 */
export const digestCiFullCollection = (
  discoveries: unknown,
  integrationCollection: unknown,
) => digest([discoveries, integrationCollection]);

/**
 * app の smoke の case が、固定した14キーの業務登録であることを照合する。
 * PR では流さず（共有 seed E2E を全件にしてしまうため）、6時間ごとの全件で流す。
 * `fixedSmoke.smokeKeys` は入替えを防ぐ照合用の記録で、PR で実行することを意味しない。
 */
const fixedAppSmokeCase = (input: PartitionInput, smokeKeys: string[]) => {
  const { fullPlan, ledger } = input;
  const item = ledger.scenarios
    .flatMap(({ cases }) => cases)
    .find(({ caseId }) => caseId === APP_SMOKE_CASE);
  const rows = fullPlan.requirements.filter(
    ({ claim }) => claim?.caseId === APP_SMOKE_CASE,
  );
  if (
    item?.status !== 'implemented' ||
    rows.some(
      ({ kind, profile, test }) =>
        kind !== 'business' ||
        profile !== 'app' ||
        test.isSetup ||
        test.expectedStatus !== 'passed' ||
        test.annotations.some(({ type }) => smokeControlAnnotations.has(type)),
    ) ||
    !isDeepStrictEqual(
      smokeKeys,
      rows.map(({ profile, test }) => registrationKey(profile, test)).sort(),
    ) ||
    fullPlan.requirements.some(
      ({ claim, test }) =>
        test.file === APP_SMOKE_FILE && claim?.caseId !== APP_SMOKE_CASE,
    )
  )
    throw new Error('固定 app smokeのexact keyまたは実行区分が一致しません。');
  return { requiredCaseIds: [SMOKE_CASE], smokeKeys };
};

const fixedPrSmoke = (input: PartitionInput, reference: CiSmokeReference) => {
  const { fullPlan, ledger, registrations } = input;
  const item = ledger.scenarios
    .flatMap(({ cases }) => cases)
    .find(({ caseId }) => caseId === SMOKE_CASE);
  const rows = fullPlan.requirements.filter(
    ({ claim }) => claim?.caseId === SMOKE_CASE,
  );
  if (
    item?.status !== 'implemented' ||
    rows.length === 0 ||
    rows.some(
      ({ kind, profile, test }) =>
        kind !== 'business' ||
        profile !== 'storybook' ||
        test.isSetup ||
        test.expectedStatus !== 'passed' ||
        test.annotations.some(({ type }) => smokeControlAnnotations.has(type)),
    )
  )
    throw new Error('固定Storybook smokeの業務登録がありません。');

  const smokeKeys = appSmokeKeys(reference.registrations);
  if (!isDeepStrictEqual(smokeKeys, appSmokeKeys(registrations)))
    throw new Error('固定 app smokeのexact keyまたは実行区分が一致しません。');
  return fixedAppSmokeCase(input, smokeKeys);
};

const assertAppRegistrations = (
  app: VerificationPlan,
  registrations: TestRegistrations,
) => {
  const registered = new Map(
    registrations.tests
      .filter(({ profile }) => profile === 'app')
      .map((entry) => [entry.key, entry]),
  );
  const business = app.requirements.filter(({ kind }) => kind === 'business');
  const businessKeys = business.map(({ profile, test }) =>
    registrationKey(profile, test),
  );
  if (
    registered.size !== business.length ||
    new Set(businessKeys).size !== business.length ||
    business.some(({ profile, test, claim }) => {
      const entry = registered.get(registrationKey(profile, test));
      return (
        isNil(entry) ||
        isNil(claim) ||
        entry.caseId !== claim.caseId ||
        entry.variant !== claim.variant ||
        entry.binding !== claim.binding
      );
    })
  )
    throw new Error('app業務登録が登録目録と一致しません。');
};

/** shardに流すcaseが無いか。plannerは空のshardのjobを起動しない。 */
export const isEmptyPlan = (plan: VerificationPlan) =>
  plan.requirements.length === 0;

/** 共有 seed E2E を流す場合の全件（全app業務登録）。 */
const fullAppPlan = (fullPlan: VerificationPlan): VerificationPlan => ({
  schemaVersion: 1,
  requirements: fullPlan.requirements.filter(
    ({ profile }) => profile === 'app',
  ),
});

/** app（共有 seed E2E）以外の全件。PR で、関係するケースを絞れないときに使う。 */
const nonAppPlan = (fullPlan: VerificationPlan): VerificationPlan => ({
  schemaVersion: 1,
  requirements: fullPlan.requirements.filter(
    ({ profile }) => profile !== 'app',
  ),
});

type FileRow = {
  test: { file: string };
  dependencies: readonly string[];
  kind: string;
};
/** 同一ファイル内のproject・repeatを分けず、登録数の多い順に最も軽い専用DBへ割り当てる。 */
const fileAssignments = (
  rows: readonly FileRow[],
  ids: readonly CiShardId[],
  threshold: number,
) => {
  const owners = new Map<string, CiShardId>();
  // runner依存や補助登録が追加された場合は、元の単一ownerのまま照合する。
  if (
    rows.length <= threshold ||
    rows.some((row) => row.dependencies.length > 0 || row.kind !== 'business')
  )
    return owners;
  const counts = new Map<string, number>();
  for (const { test } of rows)
    counts.set(test.file, (counts.get(test.file) ?? 0) + 1);
  const loads = ids
    .slice(0, Math.ceil(rows.length / threshold))
    .map((id) => ({ id, count: 0 }));
  for (const [file, count] of [...counts].sort(
    ([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0),
  )) {
    const owner = loads.reduce((best, item) =>
      item.count < best.count ? item : best,
    );
    owners.set(file, owner.id);
    owner.count += count;
  }
  return owners;
};

export const integrationAssignments = (rows: readonly FileRow[]) =>
  fileAssignments(rows, ['integration', 'integration-2', 'integration-3'], 180);

// DB起動・Next.jsビルドをもう1台分要するため、広範囲の変更だけを分ける。
export const isolatedAssignments = (rows: readonly FileRow[]) =>
  fileAssignments(rows, ['isolated', 'isolated-2'], 60);

// もう1回のbuildを要するため、小さい変更ではRunnerを追加しない。
export const storybookAssignments = (rows: readonly FileRow[]) =>
  fileAssignments(rows, ['storybook', 'storybook-2'], 140);

const partitionPlans = (
  plan: VerificationPlan,
  fullPlan: VerificationPlan,
  ledger: Ledger,
  isStaticOnly: boolean,
) => {
  const keys = plan.requirements.map(({ key }) => key);
  const appPlan = fullAppPlan(plan);
  // appはPC/SP両方をまとめて全件選択するか、空のどちらか。実行先だけ独立させる。
  if (
    new Set(keys).size !== keys.length ||
    (!isStaticOnly &&
      !plan.requirements.some(
        ({ profile, kind }) => profile !== 'app' && kind === 'business',
      )) ||
    (!isEmptyPlan(appPlan) &&
      (!isDeepStrictEqual(appPlan, fullAppPlan(fullPlan)) ||
        !appPlan.requirements.some(({ kind }) => kind === 'business')))
  )
    throw new Error('全app業務登録を一意に分割できません。');

  const assignments = integrationAssignments(
    plan.requirements.filter((row) => row.profile === 'integration'),
  );
  const isolated = isolatedAssignments(
    plan.requirements.filter((row) => row.profile === 'isolated'),
  );
  const stories = storybookAssignments(
    plan.requirements.filter((row) => row.profile === 'storybook'),
  );
  const shardFor = ({
    profile,
    test,
  }: VerificationPlan['requirements'][number]): CiShardId => {
    if (profile === 'app') {
      const project = sharedSeedProjectSchema.parse(test.project);
      return project === 'chromium' || project === 'chromium-auth'
        ? 'shared-seed-desktop'
        : 'shared-seed-mobile';
    }
    if (profile === 'integration')
      return assignments.get(test.file) ?? 'integration';
    if (profile === 'isolated') return isolated.get(test.file) ?? 'isolated';
    if (profile === 'storybook') return stories.get(test.file) ?? 'storybook';
    throw new Error('未知のCI実行profileです。');
  };
  const planFor = (id: CiShardId): VerificationPlan => ({
    schemaVersion: 1,
    requirements: plan.requirements.filter((entry) => shardFor(entry) === id),
  });
  const plans = {
    integration: planFor('integration'),
    'integration-2': planFor('integration-2'),
    'integration-3': planFor('integration-3'),

    isolated: planFor('isolated'),
    'isolated-2': planFor('isolated-2'),
    storybook: planFor('storybook'),
    'storybook-2': planFor('storybook-2'),
    'shared-seed-desktop': planFor('shared-seed-desktop'),
    'shared-seed-mobile': planFor('shared-seed-mobile'),
  };
  for (const shard of Object.values(plans)) {
    if (isEmptyPlan(shard)) continue;
    if (!shard.requirements.some(({ kind }) => kind === 'business'))
      throw new Error('CI shardに業務登録がありません。');
    const required = new Set(shard.requirements.map(({ key }) => key));
    if (
      shard.requirements.some(({ dependencies }) =>
        dependencies.some((key) => !required.has(key)),
      )
    )
      throw new Error('CI shardをまたぐか不足するrunner依存があります。');
  }
  const splitKeys = Object.values(plans).flatMap((shard) =>
    shard.requirements.map(({ key }) => key),
  );
  if (!isDeepStrictEqual(splitKeys.sort(), keys.sort()))
    throw new Error('CI shardのexact key集合が一致しません。');
  const selectedCases = new Set(
    plan.requirements.flatMap(({ claim }) =>
      isNil(claim) ? [] : [claim.caseId],
    ),
  );
  const complete = new Set(
    ledger.executionGroups
      .filter(({ caseIds }) => caseIds.every((id) => selectedCases.has(id)))
      .map(({ id }) => id),
  );
  if (
    ledger.executionGroups.some(
      ({ id, caseIds, dependsOn }) =>
        caseIds.some((caseId) => selectedCases.has(caseId)) &&
        (!complete.has(id) ||
          dependsOn.some((dependency) => !complete.has(dependency))),
    )
  )
    throw new Error('CI全体のexecutionGroupが閉じていません。');
  return plans;
};

/** 選択と閉包を全体で確定してから、既存のowner境界だけで実行計画を分ける。 */
export const createCiPartitionManifest = (input: PartitionInput) => {
  const {
    fullPlan,
    workflow,
    eventPolicy,
    snapshotDigest,
    inputsDigest,
    fullCollectionDigest,
  } = input;
  const changeDecision = isNil(input.changeDecision)
    ? null
    : selectionDecisionSchema.parse(input.changeDecision);
  const fullPlanDigest = digestVerificationPlan(fullPlan);
  const isStaticOnly = eventPolicy.execution === 'static-only';
  let plan: VerificationPlan = isStaticOnly
    ? { schemaVersion: 1, requirements: [] }
    : fullPlan;
  let fixedSmoke: CiPartitionManifest['fixedSmoke'] = {
    requiredCaseIds: [],
    smokeKeys: [],
  };
  let projectionReasons: SelectionReason[] = [];
  let smokeReference: CiPartitionManifest['smokeReference'] = null;
  if (eventPolicy.event === 'pull_request') {
    if (
      isNil(changeDecision) ||
      changeDecision.head !== eventPolicy.head ||
      changeDecision.base !== eventPolicy.impactBase ||
      changeDecision.snapshotDigest !== snapshotDigest
    )
      throw new Error('PRの差分判断がイベントまたはsnapshotと一致しません。');
    if (changeDecision.mode !== 'direct')
      throw new Error('PRの差分判断が実行方針と一致しません。');
    const reference = input.smokeReference;
    if (isNil(reference))
      throw new Error('静的比較元の app smokeを取得できません。');
    fixedSmoke = fixedPrSmoke(input, reference);
    const keyDigest = digestAppSmokeKeys(fixedSmoke.smokeKeys);
    if (reference.revision !== eventPolicy.staticBase.sha)
      throw new Error('PRの固定 app smokeの比較元が一致しません。');
    smokeReference = {
      revision: reference.revision,
      keyDigest,
    };
    const effective = projectSelection({
      decision: changeDecision,
      fullPlan,
      ledger: input.ledger,
      registrations: input.registrations,
      mandatoryCaseIds: fixedSmoke.requiredCaseIds,
    });
    if (isNil(effective)) throw new Error('CI実行計画が空です。');
    plan = input.runnerSelectionFallback
      ? nonAppPlan(fullPlan)
      : effective.plan;
    projectionReasons = [...effective.reasons];
    if (input.runnerSelectionFallback)
      projectionReasons.unshift(
        selectionReason('RUNNER_SELECTION_UNREPRESENTABLE'),
      );
  } else if (!isNil(changeDecision) || input.runnerSelectionFallback)
    throw new Error('全件イベントに差分判断を指定できません。');

  const plans = partitionPlans(plan, fullPlan, input.ledger, isStaticOnly);
  // 共有 seed E2E が空でも、app業務登録と登録目録の対応は全件で照合する。
  assertAppRegistrations(fullAppPlan(fullPlan), input.registrations);
  const describe = (id: CiShardId) => ({
    id,
    planDigest: digestVerificationPlan(plans[id]),
    requiredKeys: plans[id].requirements.map(({ key }) => key).sort(),
  });
  const manifest = ciPartitionManifestSchema.parse({
    schemaVersion: 1,
    workflow,
    eventPolicy,
    snapshotDigest,
    inputsDigest,
    fullCollectionDigest,
    fullPlanDigest,
    effectivePlanDigest: digestVerificationPlan(plan),
    fullPlan,
    changeDecision,
    decisionDigest: digest(changeDecision),
    fixedSmoke,
    smokeReference,
    ...(input.runnerSelectionFallback ? { runnerSelectionFallback: true } : {}),
    projectionReasons,
    shards: ciShardIdSchema.options.map(describe),
  });
  return { manifest, plans };
};

/** job間で受け取ったmanifestのキーや理由を、台帳と全件planから再投影する。 */
export const validateCiPartitionManifest = ({
  manifest: raw,
  ledger,
  registrations,
  smokeReference,
}: LedgerInputs & { manifest: unknown }) => {
  const manifest = ciPartitionManifestSchema.parse(raw);
  const { smokeReference: _savedReference, ...manifestInputs } = manifest;
  const rebuilt = createCiPartitionManifest({
    ...manifestInputs,
    ledger,
    registrations,
    ...(isNil(smokeReference) ? {} : { smokeReference }),
  });
  if (!isDeepStrictEqual(manifest, rebuilt.manifest))
    throw new Error('CI manifestが全件計画からの分割と一致しません。');
  return rebuilt;
};
