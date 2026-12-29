import { isNil } from 'ramda';
import { describe, expect, it } from 'vitest';

import {
  createCiPartitionManifest,
  integrationAssignments,
  isEmptyPlan,
  isolatedAssignments,
  storybookAssignments,
  validateCiPartitionManifest,
} from './ciPartition';
import { APP_SMOKE_CASE } from './ciSmokeReference';
import {
  ciPartitionFixture,
  directGapFixture,
  fullRunFixture,
  mergeQueueFixture,
} from './fixtures/ciPartition';
import { githubEventPolicySchema } from './githubEventSchema';
import { registrationKey } from './testRegistrationDiscovery';
import { digestVerificationPlan } from './verificationPlanDigest';

describe('CIの有効計画とowner分割', () => {
  it('PRの文書のみの変更では固定Storybookだけを流し、共有 seed E2E を空にする', () => {
    const input = ciPartitionFixture();
    const { manifest, plans } = createCiPartitionManifest(input);
    expect(manifest.changeDecision).toEqual(input.changeDecision);
    expect(manifest.changeDecision?.requestedRequiredKeys).toEqual([]);
    expect(manifest.projectionReasons.map(({ code }) => code)).toEqual([
      'CI_FIXED_SMOKE',
    ]);
    expect(plans.storybook.requirements).toEqual([input.storyRow]);
    for (const id of ['shared-seed-desktop', 'shared-seed-mobile'] as const)
      expect(plans[id]).toEqual({ schemaVersion: 1, requirements: [] });
    expect(manifest.shards[7]).toMatchObject({
      id: 'shared-seed-desktop',
      requiredKeys: [],
    });
    expect(manifest.fixedSmoke.smokeKeys).toEqual(
      input.smokeReference.registrations.tests
        .filter(({ caseId }) => caseId === APP_SMOKE_CASE)
        .map(({ key }) => key)
        .sort(),
    );
    expect(validateCiPartitionManifest({ ...input, manifest })).toEqual({
      manifest,
      plans,
    });
  });

  it('保存manifestで空の共有 seed E2E に登録を足しても再射影で拒否する', () => {
    const input = ciPartitionFixture();
    const { manifest } = createCiPartitionManifest(input);
    manifest.shards[7].requiredKeys.push(input.appRow.key);
    expect(() => validateCiPartitionManifest({ ...input, manifest })).toThrow(
      /分割/u,
    );
  });

  it('runner fallbackを外した保存manifestは、再射影で拒否する', () => {
    const input = ciPartitionFixture();
    const { manifest } = createCiPartitionManifest({
      ...input,
      runnerSelectionFallback: true,
    });
    expect(manifest.changeDecision).toEqual(input.changeDecision);
    const { runnerSelectionFallback: _fallback, ...withoutFallback } = manifest;
    expect(() =>
      validateCiPartitionManifest({ ...input, manifest: withoutFallback }),
    ).toThrow('分割と一致しません');
  });

  it('PRの選択をたどった先にappの登録があれば拒否する', () => {
    const input = ciPartitionFixture();
    const appCase = input.appRow.claim?.caseId;
    const isolatedCase = input.isolatedRow.claim?.caseId;
    if (appCase === undefined || isolatedCase === undefined)
      throw new Error('fixture不足');
    input.changeDecision.requestedRequiredKeys = [input.isolatedRow.key];
    input.changeDecision.caseIds = [isolatedCase];
    input.ledger.executionGroups.push({
      id: 'cross-profile',
      caseIds: [appCase, isolatedCase],
      dependsOn: [],
    });
    expect(() => createCiPartitionManifest(input)).toThrow(/appの登録/u);
  });

  it('全件では分割の和が全登録と一致する', () => {
    const input = fullRunFixture();
    const { manifest, plans } = createCiPartitionManifest(input);
    expect(manifest.effectivePlanDigest).toBe(
      digestVerificationPlan(input.fullPlan),
    );
    expect(manifest.fixedSmoke).toEqual({
      requiredCaseIds: [],
      smokeKeys: [],
    });
    expect(
      Object.values(plans)
        .flatMap(({ requirements }) => requirements)
        .map(({ key }) => key)
        .sort(),
    ).toEqual(input.fullPlan.requirements.map(({ key }) => key).sort());
  });

  it('キューではshardをすべて空にし、app登録と登録目録の照合は残す', () => {
    const input = mergeQueueFixture();
    const { manifest, plans } = createCiPartitionManifest(input);
    expect(Object.values(plans).every(isEmptyPlan)).toBe(true);
    // 全件を流していないことが、証跡のdigestの違いで分かる。
    expect(manifest.fullPlanDigest).toBe(
      digestVerificationPlan(input.fullPlan),
    );
    expect(manifest.effectivePlanDigest).not.toBe(manifest.fullPlanDigest);
    expect(validateCiPartitionManifest({ ...input, manifest })).toEqual({
      manifest,
      plans,
    });
    // 全件の分割を書き込んだ計画は、作り直した計画と一致しない。
    const full = createCiPartitionManifest(ciPartitionFixture()).manifest;
    expect(() =>
      validateCiPartitionManifest({
        ...input,
        manifest: { ...manifest, shards: full.shards },
      }),
    ).toThrow();
    input.registrations.tests.pop();
    expect(() => createCiPartitionManifest(input)).toThrow(/登録目録/u);
  });

  it('PRは選んだケースと固定smokeだけを流し、appを流さない', () => {
    const input = directGapFixture();
    input.changeDecision.requestedRequiredKeys = [input.isolatedRow.key];
    const { manifest, plans } = createCiPartitionManifest(input);
    expect(plans.isolated.requirements).toEqual([input.isolatedRow]);
    expect(plans.storybook.requirements).toEqual([input.storyRow]);
    expect(isEmptyPlan(plans['shared-seed-desktop'])).toBe(true);
    expect(isEmptyPlan(plans['shared-seed-mobile'])).toBe(true);
    expect(manifest.changeDecision?.coverageGaps).toEqual(
      input.changeDecision.coverageGaps,
    );
    expect(validateCiPartitionManifest({ ...input, manifest })).toEqual({
      manifest,
      plans,
    });
  });

  it('PRのrunner fallbackは、app以外の全件に広げる', () => {
    const input = directGapFixture();
    const { manifest, plans } = createCiPartitionManifest({
      ...input,
      runnerSelectionFallback: true,
    });
    expect(plans.isolated.requirements).toEqual([input.isolatedRow]);
    expect(plans.storybook.requirements).toEqual([input.storyRow]);
    expect(isEmptyPlan(plans['shared-seed-desktop'])).toBe(true);
    expect(isEmptyPlan(plans['shared-seed-mobile'])).toBe(true);
    expect(manifest.projectionReasons.map(({ code }) => code)).toContain(
      'RUNNER_SELECTION_UNREPRESENTABLE',
    );
  });

  it('PRでは直接関係だけの選択以外を受け付けない', () => {
    const input = ciPartitionFixture();
    input.changeDecision.mode = 'docs-only';
    expect(() => createCiPartitionManifest(input)).toThrow(/実行方針/u);
  });

  it('app必須のreplacementが登録目録から消えた場合は失敗する', () => {
    const input = ciPartitionFixture();
    input.registrations.tests.shift();
    expect(() => createCiPartitionManifest(input)).toThrow(/登録目録/u);
  });

  it('runner依存のownerが異なる場合は必要登録を落とさず失敗する', () => {
    const input = fullRunFixture();
    input.storyRow.dependencies.push(input.appRow.key);
    expect(() => createCiPartitionManifest(input)).toThrow(/runner依存/u);
  });

  it('別の非app profileのrunner依存は独立shardで成功と扱わない', () => {
    const input = ciPartitionFixture();
    input.storyRow.dependencies.push(input.isolatedRow.key);
    input.changeDecision.fullPlanDigest = digestVerificationPlan(
      input.fullPlan,
    );
    expect(() =>
      createCiPartitionManifest({ ...input, runnerSelectionFallback: true }),
    ).toThrow(/runner依存/u);
  });

  it('保存manifestから業務登録を別shardへ移し替えても再射影で拒否する', () => {
    const input = ciPartitionFixture();
    const { manifest } = createCiPartitionManifest(input);
    manifest.shards[0].requiredKeys.push(input.appRow.key);
    manifest.shards[7].requiredKeys.splice(0, 1, input.storyRow.key);
    expect(() => validateCiPartitionManifest({ ...input, manifest })).toThrow(
      /分割/u,
    );
  });
});

describe('CI固定smokeの完全性', () => {
  it.each([
    'missing',
    'planned',
    'skip',
    'only',
  ] as const)('Storybook smokeが%sなら非appを補えない', (failure) => {
    const input = ciPartitionFixture();
    const cases = input.ledger.scenarios[0]?.cases;
    const smoke = cases?.find(
      ({ caseId }) => caseId === 'scenario-search-reset',
    );
    if (smoke === undefined || cases === undefined)
      throw new Error('fixture不足');
    if (failure === 'missing') cases.splice(cases.indexOf(smoke), 1);
    else if (failure === 'planned') smoke.status = 'planned';
    else input.storyRow.test.annotations.push({ type: failure });
    input.changeDecision.fullPlanDigest = digestVerificationPlan(
      input.fullPlan,
    );
    expect(() => createCiPartitionManifest(input)).toThrow(/Storybook smoke/u);
  });

  it('app smokeを同数の異なるcanonical keyで置き換えても通さない', () => {
    const input = ciPartitionFixture();
    const row = input.registrations.tests.find(
      ({ caseId }) => caseId === APP_SMOKE_CASE,
    );
    const smoke = input.fullPlan.requirements.find(
      ({ claim }) => claim?.caseId === APP_SMOKE_CASE,
    );
    if (row === undefined || smoke === undefined)
      throw new Error('fixture不足');
    row.titlePath = ['別の既存test'];
    row.key = registrationKey(row.profile, row);
    smoke.test.titlePath = row.titlePath;
    input.changeDecision.fullPlanDigest = digestVerificationPlan(
      input.fullPlan,
    );
    expect(() => createCiPartitionManifest(input)).toThrow(/exact key/u);
  });

  it('app smokeのcaseはPRの固定smokeに含めず、全件イベントで流す', () => {
    const input = ciPartitionFixture();
    const { manifest, plans } = createCiPartitionManifest(input);
    const smokeKeys = input.fullPlan.requirements
      .filter(({ claim }) => claim?.caseId === APP_SMOKE_CASE)
      .map(({ key }) => key);
    expect(smokeKeys).toHaveLength(14);
    // PRの差分が docs だけなら app smoke は流さず、6時間ごとの全件で流す
    expect(manifest.fixedSmoke.requiredCaseIds).toEqual([
      'scenario-search-reset',
    ]);
    expect(plans['shared-seed-desktop'].requirements).toEqual([]);
    expect(manifest.fixedSmoke.smokeKeys).toEqual(
      input.smokeReference.registrations.tests
        .filter(({ caseId }) => caseId === APP_SMOKE_CASE)
        .map(({ key }) => key)
        .sort(),
    );
    const eventPolicy = githubEventPolicySchema.parse({
      ...input.eventPolicy,
      event: 'workflow_dispatch',
      eventRef: 'refs/heads/develop',
      staticBase: { kind: 'self', sha: input.eventPolicy.head },
      impactBase: null,
      execution: 'full-required',
    });
    const full = createCiPartitionManifest({
      ...input,
      eventPolicy,
      changeDecision: null,
    });
    expect(
      [
        ...full.plans['shared-seed-desktop'].requirements,
        ...full.plans['shared-seed-mobile'].requirements,
      ]
        .map(({ key }) => key)
        .filter((key) => smokeKeys.includes(key))
        .sort(),
    ).toEqual([...smokeKeys].sort());
  });

  it.each([
    'partial',
    'skip',
    'missing-row',
    'planned',
  ] as const)('app smokeのcaseが%sなら拒否する', (failure) => {
    const input = ciPartitionFixture();
    const smokeCase = input.ledger.scenarios[0]?.cases.find(
      ({ caseId }) => caseId === APP_SMOKE_CASE,
    );
    const registered = input.registrations.tests.find(
      ({ caseId }) => caseId === APP_SMOKE_CASE,
    );
    const row = input.fullPlan.requirements.find(
      ({ claim }) => claim?.caseId === APP_SMOKE_CASE,
    );
    if (isNil(smokeCase) || isNil(registered) || isNil(row))
      throw new Error('fixture不足');
    if (failure === 'partial') {
      // 一部の登録が欠けた目録は認めない
      input.registrations.tests.splice(
        input.registrations.tests.indexOf(registered),
        1,
      );
    } else if (failure === 'skip') row.test.annotations.push({ type: 'skip' });
    else if (failure === 'missing-row')
      input.fullPlan.requirements.splice(
        input.fullPlan.requirements.indexOf(row),
        1,
      );
    else smokeCase.status = 'planned';
    input.changeDecision.fullPlanDigest = digestVerificationPlan(
      input.fullPlan,
    );
    expect(() => createCiPartitionManifest(input)).toThrow(/app smoke/u);
  });
});

describe('Integrationのファイル単位の分割', () => {
  const rows = Array.from({ length: 498 }, (_, i) => ({
    test: { file: String(i % 63) },
    dependencies: [],
    kind: 'business',
  }));
  it('入力順に依存せず、同一ファイルは同じDBで実行する', () => {
    const owners = integrationAssignments(rows);
    expect(owners.size).toBe(63);
    expect(owners).toEqual(integrationAssignments([...rows].reverse()));
    const assigned = rows.map((row) => owners.get(row.test.file));
    expect(new Set(assigned)).toEqual(
      new Set(['integration', 'integration-2', 'integration-3']),
    );
    for (const id of new Set(assigned))
      expect(assigned.filter((x) => x === id).length).toBeLessThanOrEqual(174);
  });
  it('少数、依存あり、補助登録ありなら余分なDBを起動しない', () => {
    expect(integrationAssignments(rows.slice(0, 180)).size).toBe(0);
    expect(
      new Set(integrationAssignments(rows.slice(0, 181)).values()).size,
    ).toBe(2);
    for (const row of [
      { kind: 'business', dependencies: ['key'] },
      { kind: 'support', dependencies: [] },
    ]) {
      expect(
        integrationAssignments([...rows, { test: { file: 'extra' }, ...row }])
          .size,
      ).toBe(0);
    }
  });
});

it('Isolatedの小規模な選択・依存project・補助登録は単一環境で照合する', () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({
    test: { file: String(i) },
    kind: 'business',
    dependencies: [],
  }));
  expect(isolatedAssignments(rows).size).toBe(0);
  for (const extra of [
    { kind: 'support', dependencies: [] },
    { kind: 'business', dependencies: ['setup'] },
  ]) {
    expect(
      isolatedAssignments([...rows, { ...extra, test: { file: 'another' } }])
        .size,
    ).toBe(0);
  }
});

it('Storybookの選択が小さいかrunnerの依存がある場合は2台に分けない', () => {
  const rows = Array.from({ length: 140 }, (_, i) => ({
    test: { file: String(i) },
    dependencies: [],
    kind: 'business',
  }));
  expect(storybookAssignments(rows).size).toBe(0);
  const extra = { test: { file: 'extra' }, dependencies: [], kind: 'business' };
  expect(new Set(storybookAssignments([...rows, extra]).values())).toEqual(
    new Set(['storybook', 'storybook-2']),
  );
  expect(
    storybookAssignments([...rows, { ...extra, dependencies: ['setup'] }]).size,
  ).toBe(0);
});
