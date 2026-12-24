import { isNil } from 'ramda';
import { describe, expect, it } from 'vitest';

import { APP_SMOKE_CASE } from './ciBootstrap';
import {
  createCiPartitionManifest,
  isEmptyPlan,
  validateCiPartitionManifest,
} from './ciPartition';
import {
  ciPartitionFixture,
  developQueueFixture,
  directFixture,
} from './fixtures/ciPartition';
import { githubEventPolicySchema } from './githubEventSchema';
import { legacyKey } from './legacy';
import { selectionReason } from './selectionSchema';
import { digestVerificationPlan } from './verificationPlanDigest';

describe('CIの有効計画とowner分割', () => {
  it('履歴移行digestはmanifest自身を信用せず検証済み静的証跡と照合する', () => {
    const input = ciPartitionFixture();
    const surfaceMigrationHistoryDigest = 'd'.repeat(64);
    const { manifest } = createCiPartitionManifest({
      ...input,
      surfaceMigrationHistoryDigest,
    });
    expect(() =>
      validateCiPartitionManifest({
        ...input,
        manifest,
        surfaceMigrationHistoryDigest,
      }),
    ).not.toThrow();
    for (const expected of [undefined, 'e'.repeat(64)])
      expect(() =>
        validateCiPartitionManifest({
          ...input,
          manifest,
          ...(isNil(expected)
            ? {}
            : { surfaceMigrationHistoryDigest: expected }),
        }),
      ).toThrow('分割と一致しません');
    const { surfaceMigrationHistoryDigest: _saved, ...missing } = manifest;
    expect(() =>
      validateCiPartitionManifest({
        ...input,
        manifest: missing,
        surfaceMigrationHistoryDigest,
      }),
    ).toThrow('分割と一致しません');
  });

  it('PRの文書のみの変更では固定Storybookだけを流し、legacy-localを空にする', () => {
    const input = ciPartitionFixture();
    const { manifest, plans } = createCiPartitionManifest(input);
    expect(manifest.changeDecision).toEqual(input.changeDecision);
    expect(manifest.changeDecision?.requestedRequiredKeys).toEqual([]);
    expect(manifest.projectionReasons.map(({ code }) => code)).toEqual([
      'CI_FIXED_SMOKE',
    ]);
    expect(plans.storybook.requirements).toEqual([input.storyRow]);
    expect(plans.storybook.allowedExtraTests).toEqual([]);
    for (const id of ['legacy-desktop', 'legacy-mobile'] as const)
      expect(plans[id]).toEqual({
        schemaVersion: 1,
        requirements: [],
        allowedExtraTests: [],
      });
    expect(manifest.shards[3]).toMatchObject({
      id: 'legacy-desktop',
      requiredKeys: [],
      extraKeys: [],
    });
    expect(manifest.fixedSmoke.legacyKeys).toEqual(
      input.smokeReference.legacy.tests.map(({ key }) => key).sort(),
    );
    expect(validateCiPartitionManifest({ ...input, manifest })).toEqual({
      manifest,
      plans,
    });
  });

  it('PRでも変更選択がlegacyを要すれば全app登録と全legacy extrasを流す', () => {
    const input = ciPartitionFixture();
    input.changeDecision.mode = 'partial';
    input.changeDecision.requestedRequiredKeys = [input.storyRow.key];
    input.changeDecision.legacyPolicy = 'legacy-local';
    input.changeDecision.reasons = [selectionReason('UNKNOWN_CHANGE')];
    const { manifest, plans } = createCiPartitionManifest(input);
    expect(plans['legacy-desktop'].requirements).toEqual([input.appRow]);
    expect([
      ...plans['legacy-desktop'].allowedExtraTests,
      ...plans['legacy-mobile'].allowedExtraTests,
    ]).toEqual(input.fullPlan.allowedExtraTests);
    expect(manifest.projectionReasons.map(({ code }) => code)).toContain(
      'LEGACY_REGRESSION_EXECUTION',
    );
  });

  it('保存manifestで空のlegacy-localに登録を足しても再射影で拒否する', () => {
    const input = ciPartitionFixture();
    const { manifest } = createCiPartitionManifest(input);
    manifest.shards[3].requiredKeys.push(input.appRow.key);
    expect(() => validateCiPartitionManifest({ ...input, manifest })).toThrow(
      /分割/u,
    );
  });

  it('runner fallbackは元の判断を保持し、再射影で全件集合を保証する', () => {
    const input = ciPartitionFixture();
    const { manifest, plans } = createCiPartitionManifest({
      ...input,
      runnerSelectionFallback: true,
    });
    expect(manifest.changeDecision).toEqual(input.changeDecision);
    expect(manifest.effectivePlanDigest).toBe(manifest.fullPlanDigest);
    expect(plans.storybook.requirements).toEqual([input.storyRow]);
    expect(plans.isolated.requirements).toEqual([input.isolatedRow]);
    expect(validateCiPartitionManifest({ ...input, manifest })).toEqual({
      manifest,
      plans,
    });
    const { runnerSelectionFallback: _fallback, ...withoutFallback } = manifest;
    expect(() =>
      validateCiPartitionManifest({ ...input, manifest: withoutFallback }),
    ).toThrow('分割と一致しません');
  });

  it('appだけの変更でも非appの固定登録を保持し、shardをまたぐgroupを閉じる', () => {
    const input = ciPartitionFixture();
    const appCase = input.appRow.claim?.caseId;
    const isolatedCase = input.isolatedRow.claim?.caseId;
    if (appCase === undefined || isolatedCase === undefined)
      throw new Error('fixture不足');
    input.changeDecision.mode = 'partial';
    input.changeDecision.requestedRequiredKeys = [input.appRow.key];
    input.changeDecision.caseIds = [appCase];
    input.changeDecision.reasons = [
      selectionReason('TEST_FILE', { caseIds: [appCase] }),
    ];
    input.ledger.executionGroups.push({
      id: 'cross-profile',
      caseIds: [appCase, isolatedCase],
      dependsOn: [],
    });
    const { manifest, plans } = createCiPartitionManifest(input);
    expect(plans.storybook.requirements).toEqual([input.storyRow]);
    expect(plans.isolated.requirements).toEqual([input.isolatedRow]);
    expect(plans['legacy-desktop'].requirements).toEqual([input.appRow]);
    expect([
      ...plans['legacy-desktop'].allowedExtraTests,
      ...plans['legacy-mobile'].allowedExtraTests,
    ]).toEqual(input.fullPlan.allowedExtraTests);
    expect(manifest.changeDecision?.requestedRequiredKeys).toEqual([
      input.appRow.key,
    ]);
    expect(manifest.projectionReasons).toContainEqual(
      expect.objectContaining({
        code: 'EXECUTION_GROUP',
        ruleIds: ['cross-profile'],
      }),
    );
  });

  it.each([
    'push',
    'schedule',
    'workflow_dispatch',
  ] as const)('%sでは分割の和が全登録・全legacy extrasと一致する', (event) => {
    const input = ciPartitionFixture();
    const { head } = input.eventPolicy;
    const eventPolicy = githubEventPolicySchema.parse({
      ...input.eventPolicy,
      event,
      eventRef: 'refs/heads/main',
      staticBase:
        event === 'push'
          ? input.eventPolicy.staticBase
          : { kind: 'self', sha: head },
      impactBase: null,
      execution: 'full-required',
    });
    const { manifest, plans } = createCiPartitionManifest({
      ...input,
      eventPolicy,
      changeDecision: null,
    });
    expect(manifest.effectivePlanDigest).toBe(
      digestVerificationPlan(input.fullPlan),
    );
    expect(manifest.fixedSmoke).toEqual({
      requiredCaseIds: [],
      legacyKeys: [],
    });
    expect(
      Object.values(plans)
        .flatMap(({ requirements }) => requirements)
        .map(({ key }) => key)
        .sort(),
    ).toEqual(input.fullPlan.requirements.map(({ key }) => key).sort());
    expect([
      ...plans['legacy-desktop'].allowedExtraTests,
      ...plans['legacy-mobile'].allowedExtraTests,
    ]).toEqual(input.fullPlan.allowedExtraTests);
  });

  it('developのキューではshardをすべて空にし、app登録と移行目録の照合は残す', () => {
    const input = developQueueFixture();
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
    input.legacy.registered.pop();
    expect(() => createCiPartitionManifest(input)).toThrow(/移行目録/u);
  });

  it('develop向けのPRは選んだケースと固定smokeだけを流し、appを流さない', () => {
    const input = directFixture();
    input.changeDecision.requestedRequiredKeys = [input.isolatedRow.key];
    const { manifest, plans } = createCiPartitionManifest(input);
    expect(plans.isolated.requirements).toEqual([input.isolatedRow]);
    expect(plans.storybook.requirements).toEqual([input.storyRow]);
    expect(isEmptyPlan(plans['legacy-desktop'])).toBe(true);
    expect(isEmptyPlan(plans['legacy-mobile'])).toBe(true);
    expect(manifest.changeDecision?.coverageGaps).toEqual(
      input.changeDecision.coverageGaps,
    );
    expect(validateCiPartitionManifest({ ...input, manifest })).toEqual({
      manifest,
      plans,
    });
  });

  it('develop向けのPRのrunner fallbackは、app以外の全件に広げる', () => {
    const input = directFixture();
    const { manifest, plans } = createCiPartitionManifest({
      ...input,
      runnerSelectionFallback: true,
    });
    expect(plans.isolated.requirements).toEqual([input.isolatedRow]);
    expect(plans.storybook.requirements).toEqual([input.storyRow]);
    expect(isEmptyPlan(plans['legacy-desktop'])).toBe(true);
    expect(isEmptyPlan(plans['legacy-mobile'])).toBe(true);
    expect(manifest.projectionReasons.map(({ code }) => code)).toContain(
      'RUNNER_SELECTION_UNREPRESENTABLE',
    );
  });

  it('直接関係だけの選択はdevelop向けのPRに限り、main向けでは受け付けない', () => {
    const direct = directFixture();
    const main = ciPartitionFixture();
    expect(() =>
      createCiPartitionManifest({ ...direct, eventPolicy: main.eventPolicy }),
    ).toThrow(/実行方針/u);
    expect(() =>
      createCiPartitionManifest({ ...main, eventPolicy: direct.eventPolicy }),
    ).toThrow(/実行方針/u);
  });

  it('app必須のreplacementが移行目録から消えた場合は失敗する', () => {
    const input = ciPartitionFixture();
    input.legacy.registered.pop();
    expect(() => createCiPartitionManifest(input)).toThrow(/移行目録/u);
  });

  it('runner依存のownerが異なる場合は必要登録を落とさず失敗する', () => {
    const input = ciPartitionFixture();
    input.storyRow.dependencies.push(input.appRow.key);
    input.changeDecision.fullPlanDigest = digestVerificationPlan(
      input.fullPlan,
    );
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
    manifest.shards[3].requiredKeys.splice(0, 1, input.storyRow.key);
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

  it('旧testを同数の異なるcanonical keyで置き換えても通さない', () => {
    const input = ciPartitionFixture();
    const row = input.legacy.tests[0];
    const extra = input.fullPlan.allowedExtraTests[0];
    if (row === undefined || extra === undefined)
      throw new Error('fixture不足');
    row.titlePath = ['別の既存test'];
    row.key = legacyKey(row.profile, row);
    extra.test.titlePath = row.titlePath;
    extra.legacy.key = row.key;
    input.changeDecision.fullPlanDigest = digestVerificationPlan(
      input.fullPlan,
    );
    expect(input.legacy.tests).toHaveLength(14);
    expect(() => createCiPartitionManifest(input)).toThrow(/exact key/u);
  });

  it('app smokeのcaseはPRの固定smokeに含めず、全件イベントで流す', () => {
    const input = ciPartitionFixture(false, 'case');
    const { manifest, plans } = createCiPartitionManifest(input);
    const smokeKeys = input.fullPlan.requirements
      .filter(({ claim }) => claim?.caseId === APP_SMOKE_CASE)
      .map(({ key }) => key);
    expect(smokeKeys).toHaveLength(14);
    // PRの差分が docs だけなら app smoke は流さず、mainへのpush等の全件で流す
    expect(manifest.fixedSmoke.requiredCaseIds).toEqual([
      'scenario-search-reset',
    ]);
    expect(plans['legacy-desktop'].requirements).toEqual([]);
    expect(manifest.fixedSmoke.legacyKeys).toEqual(
      input.smokeReference.legacy.tests.map(({ key }) => key).sort(),
    );
    const eventPolicy = githubEventPolicySchema.parse({
      ...input.eventPolicy,
      event: 'push',
      eventRef: 'refs/heads/main',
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
        ...full.plans['legacy-desktop'].requirements,
        ...full.plans['legacy-mobile'].requirements,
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
    const input = ciPartitionFixture(false, 'case');
    const smokeCase = input.ledger.scenarios[0]?.cases.find(
      ({ caseId }) => caseId === APP_SMOKE_CASE,
    );
    const registered = input.legacy.registered.find(
      ({ caseId }) => caseId === APP_SMOKE_CASE,
    );
    const row = input.fullPlan.requirements.find(
      ({ claim }) => claim?.caseId === APP_SMOKE_CASE,
    );
    if (isNil(smokeCase) || isNil(registered) || isNil(row))
      throw new Error('fixture不足');
    if (failure === 'partial') {
      // 一部だけ旧testに戻した混在は認めない
      input.legacy.registered.splice(
        input.legacy.registered.indexOf(registered),
        1,
      );
      const { caseId: _c, variant: _v, binding: _b, ...entry } = registered;
      input.legacy.tests.push(entry);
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
    expect(() => createCiPartitionManifest(input)).toThrow(/legacy smoke/u);
  });

  it.each([
    'missing',
    'deferred-live',
  ] as const)('legacy smokeの%sを拒否する', (failure) => {
    const input = ciPartitionFixture();
    const extra = input.fullPlan.allowedExtraTests[0];
    if (extra === undefined) throw new Error('fixture不足');
    if (failure === 'missing') input.fullPlan.allowedExtraTests.shift();
    else
      extra.legacy = {
        key: extra.legacy.key,
        fingerprint: extra.legacy.fingerprint,
        disposition: 'deferred-live',
        reason: 'fixture',
      };
    input.changeDecision.fullPlanDigest = digestVerificationPlan(
      input.fullPlan,
    );
    expect(() => createCiPartitionManifest(input)).toThrow(/exact key/u);
  });
});
