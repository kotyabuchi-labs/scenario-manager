import { describe, expect, it } from 'vitest';

import { buildAudit } from '../req-viewer/audit';
import {
  caseResults,
  readResults,
  summarizeRun,
  unitResults,
} from '../req-viewer/results';
import { evaluateCriteriaCoverage } from './criteriaCoverage';
import { criterionFixture, emptyCriteriaState } from './fixtures/criteria';
import { verificationFixture } from './fixtures/verification';

import { join } from 'node:path';

import type { CommonTarget } from '../../e2e/ledger/schema';
import type { Criterion } from './criteria';
import type { VerificationReceipt } from './verificationReceiptSchema';

const before = criterionFixture({
  conditions: [
    { id: 'create', expectation: '作成時に通知が1件届く' },
    { id: 'update', expectation: '更新時に通知が1件届く' },
  ],
});
const setup = (current: Criterion, previous = before) => {
  const state = emptyCriteriaState();
  state.requirements.entries = [current];
  const ref = current.conditions ? `${current.id}#create` : current.id;
  state.testLinks.links.push({
    id: ref,
    file: 'src/a.test.ts',
    line: 13,
    layer: 'unit',
    name: '追加する',
  });
  const coverage = evaluateCriteriaCoverage(state, {
    requirements: state.requirements,
    pending: undefined,
  });
  const doc = {
    file: current.file,
    title: 'サンプル',
    feature: 'sample',
    format: 'new',
    status: null,
    mock: null,
    plan: null,
    markdown: '',
    decisions: [],
    criteria: [{ id: current.id, section: '', line: 11 }],
  } as const;
  const input: Parameters<typeof buildAudit>[0] = {
    docs: [
      { ...doc, criteria: [...doc.criteria], decisions: [] },
      { ...doc, file: 'old.md', format: 'old', criteria: [], decisions: [] },
    ],
    criteria: coverage.criteria,
    previous: [previous],
    previousTargets: [],
    targets: [],
    pending: {},
    cases: new Map(),
    units: [],
    results: readResults('.'),
  };
  return input;
};
const commonTarget = (name: string, expectation: string): CommonTarget => ({
  target: name,
  criteria: [
    {
      id: before.id,
      conditions: [
        { id: 'guest', expectation, evidence: [{ unit: 'example' }] },
      ],
    },
  ],
});
describe('要件の一括点検', () => {
  it('対応と実行を区別し、旧形式も残す', () => {
    const audit = buildAudit(setup(before));
    expect(audit.documents.map((d) => d.state)).toEqual([
      '点検対象',
      '未点検（旧形式）',
    ]);
    expect(audit.features[0]).toMatchObject({
      requirements: 1,
      missing: 1,
      review: 0,
    });
    expect(audit.rows.map((q) => [q.registration, q.result])).toEqual([
      ['テストあり', '記録なし'],
      ['不足', '記録なし'],
    ]);
  });
  it('同じ条件 ID の期待結果だけを変えるとテストと確認箇所を出す', () => {
    const input = setup({
      ...before,
      conditions: before.conditions?.map((c) =>
        c.id === 'create'
          ? { ...c, expectation: '作成しても通知が届かない' }
          : c,
      ),
    });
    const rows = buildAudit(input).rows;
    expect(rows[0]?.review?.before).toContain('通知が1件届く');
    expect(rows[0]?.review?.after).toContain('届かない');
    expect(rows[0]?.tests[0]).toMatchObject({
      test: '追加する',
      file: 'src/a.test.ts',
      line: 13,
    });
    expect(rows[1]?.review).toBeNull();
    expect(
      buildAudit({ ...input, previous: [] }).rows.every((row) => !row.review),
    ).toBe(true);
  });
  it('条件の順序や不足理由を変えても期待結果に変更がなければ見直し不要', () => {
    const criterion = {
      ...before,
      conditions: [...(before.conditions ?? [])]
        .reverse()
        .map((c) => ({ ...c, reason: '準備中' })),
    };
    expect(buildAudit(setup(criterion)).rows.filter((r) => r.review)).toEqual(
      [],
    );
  });

  it('条件なしの要件は statement の変更を検出する', () => {
    const input = setup(
      criterionFixture({ statement: '一覧から消える' }),
      criterionFixture(),
    );
    expect(buildAudit(input).rows[0]?.review?.after).toBe('一覧から消える');
  });
  it('共通要件は同じ条件IDでも入口ごとに比較し、未判定を変更に数えない', () => {
    const c = criterionFixture({ scope: ['screen'] });
    const data = setup(c, c);
    data.targets = [commonTarget('a', '401'), commonTarget('b', '403')];
    data.previousTargets = [commonTarget('a', '403'), commonTarget('b', '403')];
    data.units = [
      {
        id: 'example',
        layer: 'unit',
        name: 'ゲスト',
        file: 'src/guest.test.ts',
        line: 5,
      },
    ];
    data.pending = { a: [`${c.id}#guest`], other: [c.id] };
    const rows = buildAudit(data).rows;
    expect(rows.filter((r) => r.review).map((r) => r.target)).toEqual(['a']);
    expect(rows.filter((r) => !r.linked).map((r) => r.target)).toEqual([
      'a',
      'other',
    ]);
  });
  it('比較元に無かった入口は、共通要件の文が変わったときだけ見直しに出す', () => {
    const c = criterionFixture({ scope: ['screen'] });
    const reviewed = (current: Criterion) => {
      const data = setup(current, c);
      data.targets = [commonTarget('a', '401'), commonTarget('added', '404')];
      data.previousTargets = [commonTarget('a', '403')];
      return buildAudit(data)
        .rows.filter((r) => r.review)
        .map((r) => r.target);
    };
    expect(reviewed(c)).toEqual(['a']);
    expect(reviewed({ ...c, statement: '一覧から消える' })).toEqual([
      'a',
      'added',
    ]);
  });
});

describe('テストの実行記録', () => {
  it('同一ファイルの同名テストを取り違えず、実行していない結果も区別する', () => {
    const test = { file: 'src/unit.test.ts', title: '保存', line: 11 };
    const run = unitResults(process.cwd(), {
      testResults: [
        {
          name: join(process.cwd(), test.file),
          assertionResults: [
            { title: '保存', location: { line: 11 }, status: 'passed' },
            { title: '保存', location: { line: 12 }, status: 'failed' },
            { title: '後日', status: 'skipped' },
            { title: '曖昧', status: 'passed' },
            { title: '曖昧', status: 'failed' },
          ],
        },
      ],
    });
    expect(run(test)).toBe('成功');
    expect(run({ ...test, line: 12 })).toBe('失敗');
    expect(run({ ...test, title: '後日' })).toBe('未実行');
    expect(run({ ...test, title: '曖昧' })).toBe('判定不能');
    expect(run({ ...test, file: 'src/other.test.ts' })).toBe('記録なし');
    expect(summarizeRun(['成功', '記録なし'])).toBe('判定不能');
    expect(summarizeRun(['記録なし', '失敗'])).toBe('失敗');
  });
  it('実行記録の case と指定した variant を照合する', () => {
    const { ledger, plan, report, stage } = verificationFixture();
    const receipt: VerificationReceipt = {
      schemaVersion: 1,
      verificationId: stage.context.verificationId,
      mode: 'full-required',
      selection: null,
      status: 'passed',
      phase: 'complete',
      selectionDigest: stage.context.selectionDigest,
      inputDigestBefore: stage.context.inputDigest,
      inputDigestAfter: stage.context.inputDigest,
      checkpoints: [],
      execution: { stages: [stage], runs: [] },
      verification: null,
      failure: null,
      sharedSeedRequested: true,
      integrationLegacyExecuted: false,
    };
    const scenario = ledger.scenarios[0]?.cases[0];
    if (!scenario) throw Error('fixture の case がありません');
    const lookup = caseResults(plan, receipt);
    expect(lookup(scenario)).toBe('成功');
    expect(lookup(scenario, ['unknown'])).toBe('判定不能');
    expect(lookup({ ...scenario, caseId: 'different' })).toBe('記録なし');
    expect(
      lookup({
        ...scenario,
        testBindings: [...scenario.testBindings, 'extra'],
      }),
    ).toBe('判定不能');
    // 別の検証 ID や、一部しか走っていない記録を今回の成功に混ぜない。
    expect(
      caseResults(plan, { ...receipt, verificationId: 'acbd12345678' })(
        scenario,
      ),
    ).toBe('記録なし');
    const partial = { ...stage, requiredKeys: [] };
    expect(
      caseResults(plan, {
        ...receipt,
        execution: { stages: [partial], runs: [] },
      })(scenario),
    ).toBe('記録なし');
    const skipped = {
      ...report,
      tests: report.tests.map((test) => ({ ...test, results: [] })),
    };
    expect(
      caseResults(plan, {
        ...receipt,
        status: 'failed',
        execution: { stages: [{ ...stage, report: skipped }], runs: [] },
      })(scenario),
    ).toBe('未実行');
    const broken = {
      ...report,
      tests: report.tests.map((t) => ({
        ...t,
        results: t.results.map((a) => ({ ...a, status: 'failed' })),
      })),
    };
    expect(
      caseResults(plan, {
        ...receipt,
        status: 'failed',
        execution: { stages: [{ ...stage, report: broken }], runs: [] },
      })(scenario),
    ).toBe('失敗');
  });
});
