import { describe, expect, it } from 'vitest';

import {
  button,
  calendarFile,
  impactFixture,
  newAdapter,
  oldAdapter,
  scenarioPath,
  scenariosFile,
  scenarioTarget,
  snapshotFixture,
} from './fixtures/selection';
import { mergeImpactGraphs, traceImpact } from './impactGraph';
import { impactRulesSchema } from './impactRulesSchema';
import {
  findUnknownImpactReferences,
  loadImpactRules,
} from './loadImpactRules';
import { projectSelection, selectImpacts } from './select';
import { assertNoOpDecision } from './selectionNoOp';
import { selectionDecisionSchema } from './selectionSchema';
import {
  compareSelectionShadow,
  type ShadowObservation,
} from './selectionShadow';
import { digestVerificationPlan } from './verificationPlanDigest';

import type { GitChangedPath } from './gitSnapshotSchema';

const changed = (newPath: string): GitChangedPath => ({
  status: 'M',
  origin: 'unstaged',
  newPath,
});

const choose = (...changes: GitChangedPath[]) => {
  const input = { ...impactFixture(), snapshot: snapshotFixture(changes) };
  const decision = selectImpacts(input);
  return {
    ...input,
    decision,
    effective: projectSelection({ ...input, decision }),
  };
};

describe('差分影響選択', () => {
  it('旧aliasを経由した依存を削除・rename時も失わない', () => {
    for (const change of [
      { status: 'D', origin: 'committed', oldPath: oldAdapter },
      {
        status: 'R',
        origin: 'staged',
        oldPath: oldAdapter,
        newPath: newAdapter,
      },
    ] as const) {
      const result = choose(change);
      expect(result.decision.reasons).toContainEqual(
        expect.objectContaining({
          code: 'GRAPH_TARGET',
          changedPaths: [oldAdapter],
          viaNodes: [scenarioTarget],
        }),
      );
      expect(result.decision.requestedRequiredKeys).toContain('scenario');
    }
    const { graph } = impactFixture();
    expect(traceImpact(graph, oldAdapter).reachedPaths).toContain(
      'src/new-location/view.ts',
    );
  });

  it('機能ディレクトリに追加した未追跡fileをgraphと独立に選ぶ', () => {
    const result = choose({
      status: 'A',
      origin: 'untracked',
      newPath: 'src/features/scenarios/added.ts',
    });
    expect(result.decision.mode).toBe('partial');
    expect(result.decision.caseIds).toEqual(['scenario']);
    expect(result.effective?.effectiveRequiredKeys).toEqual([
      'preview-base',
      'preview-setup',
      'scenario',
      'scenario-repeat',
    ]);
  });

  it('stagedとunstagedの両方、および登録済テスト単体の差分を選ぶ', () => {
    const result = choose(
      {
        status: 'M',
        origin: 'staged',
        newPath: calendarFile,
      },
      changed(scenariosFile),
    );
    expect(result.decision.mode).toBe('partial');
    expect(result.decision.caseIds).toEqual([
      'calendar-a',
      'calendar-b',
      'scenario',
    ]);
    expect(result.effective?.effectiveRequiredKeys).not.toContain('rpc');
    expect(result.effective?.legacyExtraKeys).toEqual([]);
  });

  it.each([
    [button, 'BROAD_CHANGE'],
    ['tsconfig.json', 'BROAD_CHANGE'],
    ['pnpm-lock.yaml', 'BROAD_CHANGE'],
    ['e2e/fixtures/actor.ts', 'BROAD_CHANGE'],
    ['e2e/ledger/scenarios/scenario.json', 'BROAD_CHANGE'],
    ['supabase/migrations/new.sql', 'DATABASE_WIDE'],
    ['docs/unknown.md', 'UNKNOWN_CHANGE'],
    ['src/features/scenarios/unknown.spec.ts', 'UNREGISTERED_TEST'],
  ])('%sを全必須へ広げる', (path, code) => {
    const result = choose(changed(path));
    expect(result.decision.mode).toBe('full-required');
    expect(result.decision.reasons).toContainEqual(
      expect.objectContaining({ code }),
    );
    expect(result.effective?.effectiveRequiredKeys).toHaveLength(
      result.fullPlan.requirements.length,
    );
    if (code === 'DATABASE_WIDE')
      expect(result.decision.coverageGaps).toContainEqual(
        expect.objectContaining({
          code: 'LEGACY_DATABASE_UNVERIFIED',
        }),
      );
  });

  it('変更fileの外にある未解決の呼出元を無視しない', () => {
    const input = impactFixture();
    input.inventories.working.diagnostics.push({
      code: 'UNRESOLVED_CALL',
      message: '動的な参照',
      severity: 'warning',
      source: { file: 'src/unrelated.ts', line: 1, column: 1 },
      anchor: {
        ownerId: 'module:src/unrelated.ts',
        syntaxHash: 'a'.repeat(64),
        occurrence: 0,
      },
    });
    const decision = selectImpacts({
      ...input,
      graph: mergeImpactGraphs(input.inventories),
      snapshot: snapshotFixture([
        { status: 'D', origin: 'committed', oldPath: oldAdapter },
      ]),
    });
    expect(decision.mode).toBe('full-required');
    expect(decision.reasons).toContainEqual(
      expect.objectContaining({ code: 'UNKNOWN_DEPENDENCY' }),
    );
  });

  it('旧規則の消えた対象と関係するbaselineを証拠不足として残す', () => {
    const input = impactFixture();
    const oldRules = structuredClone(input.rules.current);
    oldRules.features[0]?.targets.push('function:retired');
    input.baseline.items.push({
      category: 'source-diagnostic',
      code: 'UNRESOLVED_CALL',
      anchor: {
        ownerId: scenarioTarget,
        syntaxHash: 'a'.repeat(64),
        occurrence: 0,
      },
    });
    const decision = selectImpacts({
      ...input,
      rules: loadImpactRules({
        current: input.rawRules,
        base: JSON.stringify(oldRules),
        ledger: input.ledger,
      }),
      snapshot: snapshotFixture([changed(oldAdapter)]),
    });
    expect(decision.coverageStatus).toBe('insufficient');
    expect(decision.coverageGaps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'RETIRED_RULE_REFERENCE',
          viaNodes: ['function:retired'],
        }),
        expect.objectContaining({
          code: 'BASELINE_RELATED',
          viaNodes: [scenarioTarget],
        }),
      ]),
    );
    expect(() =>
      loadImpactRules({
        current: JSON.stringify(oldRules),
        base: input.rawRules,
        ledger: input.ledger,
      }),
    ).toThrow(/現行台帳/u);
    // 静的検査で指摘できるよう、参照切れの規則の ID を返す
    expect(
      findUnknownImpactReferences(
        impactRulesSchema.parse(oldRules),
        input.ledger,
      ),
    ).not.toHaveLength(0);
    expect(
      findUnknownImpactReferences(
        impactRulesSchema.parse(JSON.parse(input.rawRules)),
        input.ledger,
      ),
    ).toEqual([]);
  });
});

describe('PRのCIの直接関係だけの選択', () => {
  const direct = (input: ReturnType<typeof impactFixture>, path: string) =>
    selectImpacts({
      ...input,
      snapshot: snapshotFixture([changed(path)]),
      isDirect: true,
    });
  const nonAppKeys = (input: ReturnType<typeof impactFixture>) =>
    input.fullPlan.requirements
      .filter(({ profile }) => profile !== 'app')
      .map(({ key }) => key)
      .sort();

  it.each([
    [button, 'BROAD_CHANGE'],
    ['pnpm-lock.yaml', 'BROAD_CHANGE'],
    ['e2e/ledger/scenarios/scenario.json', 'BROAD_CHANGE'],
    ['docs/unknown.md', 'UNKNOWN_CHANGE'],
  ])('%sでは広げず、理由を定期の全件に回す分として残す', (path, code) => {
    const input = impactFixture();
    const decision = direct(input, path);
    expect(decision).toMatchObject({
      mode: 'direct',
      requestedRequiredKeys: [],
      legacyPolicy: 'omit',
      coverageStatus: 'insufficient',
    });
    expect(decision.coverageGaps).toContainEqual(
      expect.objectContaining({ code, changedPaths: [path] }),
    );
  });

  it('依存をたどれないファイルがあっても、たどれたケースだけを選ぶ', () => {
    const input = impactFixture();
    input.graph.unresolvedPaths.add('src/unrelated.ts');
    input.graph.sourcePaths.add(oldAdapter);
    const decision = direct(input, oldAdapter);
    expect(decision.requestedRequiredKeys).toEqual([
      'scenario',
      'scenario-repeat',
    ]);
    expect(decision.coverageGaps).toContainEqual(
      expect.objectContaining({ code: 'UNKNOWN_DEPENDENCY' }),
    );
  });

  it.each([
    'e2e/fixtures/actor.ts',
    'tsconfig.json',
    'supabase/migrations/new.sql',
  ])('テストの環境である%sの変更は、app以外の全件に広げる', (path) => {
    const input = impactFixture();
    const decision = direct(input, path);
    expect(decision.mode).toBe('direct');
    expect(decision.requestedRequiredKeys).toEqual(nonAppKeys(input));
  });

  it.each([
    'unavailable',
    'incomplete',
  ] as const)('依存の追跡が%sなら、smokeだけにせずapp以外の全件に戻す', (kind) => {
    const input = impactFixture();
    const graph =
      kind === 'unavailable'
        ? mergeImpactGraphs(null)
        : { ...input.graph, hasErrors: true };
    const decision = direct({ ...input, graph }, scenarioPath);
    expect(decision.requestedRequiredKeys).toEqual(nonAppKeys(input));
  });

  it('appのケースと未移行の旧テストは流さず、回した分を残す', () => {
    const input = impactFixture();
    const app = direct(input, 'e2e/sample.spec.ts');
    expect(app).toMatchObject({
      requestedRequiredKeys: [],
      caseIds: [],
      legacyPolicy: 'omit',
    });
    const appCases = input.fullPlan.requirements.flatMap(
      ({ profile, claim }) =>
        profile === 'app' && claim ? [claim.caseId] : [],
    );
    expect(app.coverageGaps).toContainEqual(
      expect.objectContaining({
        code: 'APP_DEFERRED',
        caseIds: [...new Set(appCases)].sort(),
      }),
    );
    expect(direct(input, 'e2e/old.spec.ts')).toMatchObject({
      requestedRequiredKeys: [],
      legacyPolicy: 'omit',
      coverageGaps: expect.arrayContaining([
        expect.objectContaining({ code: 'LEGACY_UNMIGRATED' }),
      ]),
    });
  });

  describe('full-only の印が付いた通しの case', () => {
    const journeyFixture = () => {
      const input = impactFixture();
      const item = input.ledger.scenarios
        .flatMap(({ cases }) => cases)
        .find(({ caseId }) => caseId === 'scenario');
      if (item === undefined) throw new Error('fixture不足');
      item.selection = 'full-only';
      return input;
    };

    it('依存から選ばれただけなら流さず、回した分と、必須の case が無いことを残す', () => {
      const decision = direct(journeyFixture(), scenarioPath);
      expect(decision).toMatchObject({
        requestedRequiredKeys: [],
        caseIds: [],
      });
      expect(decision.coverageGaps).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'FULL_ONLY_DEFERRED',
            caseIds: ['scenario'],
          }),
          expect.objectContaining({ code: 'NO_REQUIRED_CASE' }),
        ]),
      );
    });

    it('spec 自体を変えたときは流す', () => {
      const decision = direct(journeyFixture(), scenariosFile);
      expect(decision.requestedRequiredKeys).toEqual([
        'scenario',
        'scenario-repeat',
      ]);
      expect(decision.coverageGaps).not.toContainEqual(
        expect.objectContaining({ code: 'FULL_ONLY_DEFERRED' }),
      );
    });

    it('テストの環境を変えて全件に広がったときは流す', () => {
      const input = journeyFixture();
      const decision = direct(input, 'e2e/fixtures/actor.ts');
      expect(decision.requestedRequiredKeys).toEqual(nonAppKeys(input));
    });

    it('develop 向けの PR 以外では、ほかの case と同じに選ぶ', () => {
      const decision = selectImpacts({
        ...journeyFixture(),
        snapshot: snapshotFixture([changed(scenarioPath)]),
      });
      expect(decision.caseIds).toContain('scenario');
    });
  });

  it('広い変更では、全体に残る不足と未移行の旧テストも回した分として残す', () => {
    const { coverageGaps } = direct(impactFixture(), button);
    const codes = coverageGaps.map(({ code }) => code);
    expect(codes).toContain('LEGACY_UNMIGRATED');
    expect(new Set(coverageGaps.map((gap) => JSON.stringify(gap))).size).toBe(
      coverageGaps.length,
    );
  });

  it('理由も回した分も無い選択と、direct以外で理由の無い選択を拒否する', () => {
    const decision = direct(impactFixture(), button);
    expect(selectionDecisionSchema.safeParse(decision).success).toBe(true);
    expect(
      selectionDecisionSchema.safeParse({
        ...decision,
        reasons: [],
        coverageGaps: [],
      }).success,
    ).toBe(false);
    expect(
      selectionDecisionSchema.safeParse({
        ...decision,
        mode: 'partial',
        reasons: [],
      }).success,
    ).toBe(false);
  });

  it('同じcaseやexecutionGroupの先にappがあるときも、実行計画にしない', () => {
    const input = impactFixture();
    const app = input.fullPlan.requirements.find(
      ({ profile, claim }) => profile === 'app' && claim !== null,
    );
    if (!app?.claim) throw new Error('fixture不足');
    const decision = direct(input, oldAdapter);
    input.ledger.executionGroups.push({
      id: 'mixed',
      caseIds: ['scenario', app.claim.caseId],
      dependsOn: [],
    });
    expect(() => projectSelection({ ...input, decision })).toThrow(/app/u);
  });

  it('文書だけの変更は、回す分が無いと記録する', () => {
    expect(direct(impactFixture(), 'README.md')).toMatchObject({
      mode: 'direct',
      requestedRequiredKeys: [],
      coverageStatus: 'no-known-gaps',
    });
  });

  it('appの登録が混ざった選択は、実行計画にしない', () => {
    const input = impactFixture();
    const decision = direct(input, scenarioPath);
    const app = input.fullPlan.requirements.find(
      ({ profile }) => profile === 'app',
    );
    if (app === undefined) throw new Error('fixture不足');
    decision.requestedRequiredKeys.push(app.key);
    expect(() => projectSelection({ ...input, decision })).toThrow(/app/u);
  });
});

describe('実行単位への拡張', () => {
  it('caseの全repeat、group全体と依存group、Vitestの全file内登録、setupの再帰依存を実行する', () => {
    const input = {
      ...impactFixture(),
      snapshot: snapshotFixture([changed(scenariosFile)]),
    };
    input.ledger.executionGroups.push(
      {
        id: 'storybook-group',
        caseIds: ['scenario', 'schedule'],
        dependsOn: ['calendar-group'],
      },
      { id: 'calendar-group', caseIds: ['calendar-a'], dependsOn: [] },
    );
    const decision = selectImpacts(input);
    const effective = projectSelection({ ...input, decision });
    expect(decision.requestedRequiredKeys).toEqual([
      'scenario',
      'scenario-repeat',
    ]);
    expect(effective?.effectiveRequiredKeys).toEqual([
      'calendar-a',
      'calendar-b',
      'preview-base',
      'preview-setup',
      'scenario',
      'scenario-repeat',
      'schedule',
    ]);
    expect(effective?.supportKeys).toEqual(['preview-base', 'preview-setup']);
    expect(effective?.reasons).toContainEqual(
      expect.objectContaining({ code: 'VITEST_FILE_CLOSURE' }),
    );
  });

  it('legacy-localに未移行を別計上し、選んだsuiteの途中だけを許さない', () => {
    const input = choose(changed('e2e/old.spec.ts'));
    expect(input.decision.coverageStatus).toBe('insufficient');
    expect(input.decision.legacyPolicy).toBe('legacy-local');
    expect(input.effective?.legacyExtraKeys).toHaveLength(2);
    expect(input.effective?.reasons).toContainEqual(
      expect.objectContaining({
        code: 'LEGACY_SERIAL_SUITE',
        ruleIds: ['old-suite'],
      }),
    );
    input.legacy.groups[0]?.testKeys.push('deferred-live-member');
    expect(() => projectSelection(input)).toThrow(/suite全体/u);
  });

  it('appの一部caseから起動しても既存ownerの全登録を照合する', () => {
    const input = choose(changed('e2e/sample.spec.ts'));
    expect(input.decision.mode).toBe('partial');
    expect(input.decision.requestedRequiredKeys).toHaveLength(4);
    expect(input.effective?.supportKeys).toHaveLength(1);
    expect(input.effective?.legacyExtraKeys).toHaveLength(2);
    expect(
      input.effective?.plan.requirements.every(
        ({ profile }) => profile === 'app',
      ),
    ).toBe(true);
  });
});

describe('0件選択の別証拠', () => {
  it.each([
    [],
    [changed('README.md')],
  ])('空または許可済みの文書差分だけを受理する', (...changes) => {
    const input = choose(...changes);
    expect(input.decision.mode).toBe('docs-only');
    expect(input.effective).toBeNull();
    expect(() =>
      assertNoOpDecision({
        ...input,
        endSnapshot: structuredClone(input.snapshot),
      }),
    ).not.toThrow();
    expect(() =>
      assertNoOpDecision({
        ...input,
        endSnapshot: { ...input.snapshot, digest: '0'.repeat(64) },
      }),
    ).toThrow(/snapshot/u);
    const snapshot = {
      ...input.snapshot,
      changedPaths: [changed('docs/unknown.md')],
    };
    expect(() =>
      assertNoOpDecision({ ...input, snapshot, endSnapshot: snapshot }),
    ).toThrow(/allowlist/u);
  });

  it('ディレクトリで許可した文書規則は配下の.mdだけを0件にする', () => {
    const base = impactFixture();
    const parsed = impactRulesSchema.parse(JSON.parse(base.rawRules));
    const rawRules = JSON.stringify({
      ...parsed,
      docsOnly: [
        ...parsed.docsOnly,
        {
          id: 'guides',
          reason: '開発の手引きのみ。',
          paths: [{ kind: 'directory', path: 'docs/guides' }],
        },
      ],
    });
    const rules = loadImpactRules({
      current: rawRules,
      base: rawRules,
      ledger: base.ledger,
    });
    const pick = (...changes: GitChangedPath[]) => {
      const input = {
        ...base,
        rawRules,
        rules,
        snapshot: snapshotFixture(changes),
      };
      return { ...input, decision: selectImpacts(input) };
    };

    const docs = pick(changed('docs/guides/nested/how-to.md'));
    expect(docs.decision.mode).toBe('docs-only');
    expect(() =>
      assertNoOpDecision({
        ...docs,
        endSnapshot: structuredClone(docs.snapshot),
      }),
    ).not.toThrow();

    expect(pick(changed('docs/guides/mock.html')).decision.mode).toBe(
      'full-required',
    );
    expect(pick(changed('docs/guides-extra/how-to.md')).decision.mode).toBe(
      'full-required',
    );
  });

  it('文書規則はディレクトリと.mdのファイルだけを受け付ける', () => {
    const parsed = impactRulesSchema.parse(
      JSON.parse(impactFixture().rawRules),
    );
    const withDocs = (path: { kind: 'file' | 'directory'; path: string }) =>
      impactRulesSchema.safeParse({
        ...parsed,
        docsOnly: [{ id: 'docs', reason: '文書のみ。', paths: [path] }],
      }).success;
    expect(withDocs({ kind: 'directory', path: 'docs' })).toBe(true);
    expect(withDocs({ kind: 'file', path: 'docs/a.md' })).toBe(true);
    expect(withDocs({ kind: 'file', path: 'docs/a.html' })).toBe(false);
  });

  it('比較元の規則・graph・実入力の証拠がなければ0件を選ばない', () => {
    const input = choose(changed('README.md'));
    const rules = loadImpactRules({
      current: input.rawRules,
      base: null,
      ledger: input.ledger,
    });
    expect(selectImpacts({ ...input, rules }).mode).toBe('full-required');
    expect(
      selectImpacts({ ...input, graph: mergeImpactGraphs(null) }).mode,
    ).toBe('full-required');
    input.snapshot.reasons.push({
      code: 'UNVERSIONED_RUNTIME_INPUT',
      paths: ['src/styled-system/css/index.mjs'],
    });
    expect(selectImpacts(input).mode).toBe('full-required');
    const decision = choose(changed('README.md')).decision;
    expect(decision.mode).toBe('docs-only');
    expect(() =>
      assertNoOpDecision({ ...input, decision, endSnapshot: input.snapshot }),
    ).toThrow(/実入力/u);
  });
});

describe('同じsnapshotのshadow比較', () => {
  const observations = () => {
    const input = choose(changed(scenariosFile));
    if (input.effective === null) throw new Error('fixture不足');
    const fullPlanDigest = digestVerificationPlan(input.fullPlan);
    const shared = {
      fullPlanDigest,
      snapshotDigest: input.snapshot.digest,
      inputDigest: 'd'.repeat(64),
      collectionDigest: 'e'.repeat(64),
      rulesDigest: input.rules.digest,
      status: 'complete' as const,
    };
    const partial: ShadowObservation = {
      ...shared,
      verificationId: 'partial',
      selectionDigest: input.effective.selectionDigest,
      requiredKeys: input.effective.effectiveRequiredKeys,
      failedRequiredKeys: [],
    };
    const full: ShadowObservation = {
      ...shared,
      verificationId: 'full',
      selectionDigest: fullPlanDigest,
      requiredKeys: input.fullPlan.requirements.map(({ key }) => key),
      failedRequiredKeys: [],
    };
    return { fullPlan: input.fullPlan, full, partial };
  };

  it('除外された必須testに入れた回帰を検出する', () => {
    const input = observations();
    expect(compareSelectionShadow(input).status).toBe('matched');
    input.full.failedRequiredKeys.push('rpc');
    expect(compareSelectionShadow(input)).toMatchObject({
      status: 'missed-required-failure',
      missedRequiredKeys: ['rpc'],
    });
  });

  it('両runが成功してもgroupの同席caseと推移的な依存caseを省略できない', () => {
    const input = observations();
    const executionGroups = [
      {
        id: 'storybook',
        caseIds: ['scenario', 'schedule'],
        dependsOn: ['bridge'],
      },
      {
        id: 'bridge',
        caseIds: ['calendar-a', 'calendar-b'],
        dependsOn: ['rpc'],
      },
      { id: 'rpc', caseIds: ['rpc'], dependsOn: [] },
    ];
    const compare = (keys: string[]) => {
      const requiredKeys = [...input.partial.requiredKeys, ...keys];
      const plan = {
        schemaVersion: 1 as const,
        requirements: input.fullPlan.requirements.filter(({ key }) =>
          requiredKeys.includes(key),
        ),
        allowedExtraTests: [],
      };
      return compareSelectionShadow({
        ...input,
        executionGroups,
        partial: {
          ...input.partial,
          requiredKeys,
          selectionDigest: digestVerificationPlan(plan),
        },
      });
    };
    expect(compare([])).toMatchObject({
      status: 'invalid',
      reasons: ['EXECUTION_GROUP_SELECTION_MISMATCH'],
    });
    expect(compare(['schedule', 'calendar-a', 'calendar-b'])).toMatchObject({
      status: 'invalid',
      reasons: ['EXECUTION_GROUP_SELECTION_MISMATCH'],
    });
    expect(
      compare(['schedule', 'calendar-a', 'calendar-b', 'rpc']).status,
    ).toBe('matched');
  });

  it.each([
    'missing',
    'cycle',
  ] as const)('選択外のgroup依存の%sも拒否する', (failure) => {
    const input = observations();
    const executionGroups = [
      { id: 'rpc', caseIds: ['rpc'], dependsOn: ['calendar'] },
      {
        id: 'calendar',
        caseIds: ['calendar-a'],
        dependsOn: [failure === 'cycle' ? 'rpc' : 'unknown'],
      },
    ];
    expect(compareSelectionShadow({ ...input, executionGroups })).toMatchObject(
      {
        status: 'invalid',
        reasons: ['EXECUTION_GROUP_SELECTION_MISMATCH'],
      },
    );
  });

  it('片方の失敗と環境不備、snapshotの混線を区別する', () => {
    const input = observations();
    input.partial.failedRequiredKeys.push('preview-base');
    expect(compareSelectionShadow(input)).toMatchObject({
      status: 'nondeterministic',
      divergentRequiredKeys: ['preview-base'],
    });
    input.full.status = 'inconclusive';
    expect(compareSelectionShadow(input).status).toBe('inconclusive');
    input.full.snapshotDigest = '0'.repeat(64);
    expect(compareSelectionShadow(input)).toMatchObject({
      status: 'invalid',
      reasons: ['SNAPSHOT_CONTEXT_MISMATCH'],
    });
  });
});
