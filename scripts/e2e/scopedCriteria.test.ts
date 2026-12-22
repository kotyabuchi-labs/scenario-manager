import { describe, expect, it } from 'vitest';

import {
  checkCriteriaPending,
  evaluateCriteriaCoverage,
  serializeCriteriaPending,
} from './criteriaCoverage';
import { criterionFixture, emptyCriteriaState } from './fixtures/criteria';
import { inventoryFixture } from './fixtures/selection';
import { parseLedger } from './ledger';
import { comparePolicy } from './policy';

import type {
  Contract,
  Execution,
  Ledger,
  LedgerCase,
  Registration,
} from '../../e2e/ledger/schema';

const ID = 'common.error.read-retry';
const home = 'page:src/app/home/page.tsx';
const notifications = 'page:src/app/notifications/page.tsx';
const execution: Execution = {
  profile: 'storybook',
  project: '',
  runtime: 'storybook',
  variant: 'failed',
  actorBindings: [],
};
const contract = (target: string): Contract => ({
  target,
  classification: 'support',
  notApplicable: [],
  requirements: [
    {
      aspect: 'error-feedback',
      layers: ['storybook'],
      expectation: 'エラーを表示して再試行できる',
      basis: ['requirements-common.md'],
      executions: [execution],
      commonCriteria: [{ id: ID, variants: ['failed'] }],
    },
  ],
});
const testCase = (target: string, caseId: string): LedgerCase => ({
  caseId,
  title: caseId,
  status: 'implemented',
  layer: 'storybook',
  fixture: 'stories',
  roles: [],
  executions: [execution],
  testBindings: ['main'],
  checks: [
    {
      target,
      aspect: 'error-feedback',
      layer: 'storybook',
      commonCriteria: [ID],
    },
  ],
});
const registration = (caseId: string): Registration => ({
  testId: caseId,
  binding: 'main',
  caseId,
  layer: 'storybook',
  repeatEach: 1,
  repeatEachIndex: 0,
  execution,
});

const fixture = () => {
  const requirements = emptyCriteriaState();
  requirements.requirements.entries.push(
    criterionFixture({ id: ID, scope: ['screen'] }),
  );
  const inventory = inventoryFixture();
  for (const id of [home, notifications])
    inventory.nodes.push({
      id,
      kind: 'page',
      source: { file: id.slice(5), line: 1, column: 1 },
      slots: [],
    });
  const ledger: Ledger = {
    schemaVersion: 1,
    profiles: [
      {
        id: 'storybook',
        layer: 'storybook',
        executions: [{ project: '', runtime: 'storybook' }],
      },
    ],
    fixtures: [{ id: 'stories', actors: [] }],
    contracts: [contract(home), contract(notifications)],
    scenarios: [
      {
        scenarioId: 'retry',
        title: '再試行',
        cases: [testCase(home, 'home-failure')],
      },
    ],
    executionGroups: [],
    exceptions: [],
  };
  const state = {
    ...requirements,
    scopedInput: {
      inventory,
      ledger,
      registrations: [registration('home-failure')],
    },
  };
  return {
    state,
    inventory,
    ledger,
    initial: { requirements: requirements.requirements, pending: undefined },
  };
};

describe('共通要件の適用先別の不足', () => {
  it('scope付き要件が存在しない場合も契約の残存参照を検出する', () => {
    const { state, initial } = fixture();
    state.requirements.entries.length = 0;
    const result = evaluateCriteriaCoverage(state, initial);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'INVALID_SCOPED_CRITERIA',
          subject: `${ID} ${home}`,
        }),
      ]),
    );
  });

  it('Workerのqualified IDを使って未登録の外部入口を候補にする', () => {
    const { state, inventory, ledger, initial } = fixture();
    const id = 'function:src/workers/discord-bot/index.ts#default/scheduled';
    state.requirements.entries.splice(
      0,
      1,
      criterionFixture({ id: ID, scope: ['background'] }),
    );
    ledger.contracts = [];
    ledger.scenarios = [];
    inventory.nodes.push({
      id,
      kind: 'function',
      symbol: 'scheduled',
      source: { file: 'src/workers/discord-bot/index.ts', line: 1, column: 1 },
      slots: [],
    });
    const result = evaluateCriteriaCoverage(state, initial);
    expect(result.issues).toEqual([]);
    expect(result.pending.scoped).toMatchObject([
      { id: ID, target: id, aspect: null },
    ]);
  });

  it('HTTP APIの応答をStorybookの登録で充足させない', () => {
    const { state, inventory, ledger, initial } = fixture();
    const target = 'api:src/app/api/example/route.ts#GET';
    state.requirements.entries.splice(
      0,
      1,
      criterionFixture({ id: ID, scope: ['http-api'], kind: 'constraint' }),
    );
    inventory.nodes.push({
      id: target,
      kind: 'api',
      source: { file: 'src/app/api/example/route.ts', line: 1, column: 1 },
      slots: [],
    });
    ledger.contracts = [{ ...contract(target), classification: 'read' }];
    ledger.scenarios[0]?.cases.splice(0, 1, testCase(target, 'home-failure'));
    const result = evaluateCriteriaCoverage(state, initial);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'INVALID_SCOPED_CRITERIA',
          subject: `${ID} ${target}`,
        }),
      ]),
    );
    expect(result.pending.scoped).toMatchObject([
      { id: ID, target, aspect: null },
    ]);
  });

  it('一方の画面の実行登録だけでは他方の画面の不足が残る', () => {
    const { state, initial } = fixture();
    const result = evaluateCriteriaCoverage(state, initial);
    expect(result.issues).toEqual([]);
    expect(result.pending.ids).toEqual([ID]);
    expect(result.pending.scoped).toMatchObject([
      { id: ID, target: notifications, aspect: 'error-feedback' },
    ]);
    expect(result.scoped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ target: home, status: 'verified' }),
        expect.objectContaining({
          target: notifications,
          status: 'unverified',
        }),
      ]),
    );
    expect(
      checkCriteriaPending(
        result,
        undefined,
        serializeCriteriaPending(result.pending),
      ),
    ).toEqual([]);
  });

  it('対象別の不足をファイルから外すとIDの集計が残っていても拒否する', () => {
    const { state, initial } = fixture();
    const result = evaluateCriteriaCoverage(state, initial);
    const tampered = { ...result.pending, scoped: [] };
    expect(
      checkCriteriaPending(
        result,
        undefined,
        serializeCriteriaPending(tampered),
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'CRITERIA_PENDING_MISMATCH',
          subject: `${ID} ${notifications}`,
        }),
      ]),
    );
  });

  it('適用先が未分類だった初回不足は対象を変えずに実行条件へ細かくできる', () => {
    const { state, ledger, initial } = fixture();
    const existing = ledger.contracts[1];
    if (!existing) throw new Error('fixture不足');
    ledger.contracts.pop();
    const prior = evaluateCriteriaCoverage(state, initial);
    expect(prior.pending.scoped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ target: notifications, aspect: null }),
      ]),
    );
    ledger.contracts.push(existing);
    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: prior.pending,
    });
    expect(result.issues).toEqual([]);
    expect(result.pending.scoped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          target: notifications,
          aspect: 'error-feedback',
        }),
      ]),
    );
  });

  it('適用が確認済みのscopeを削ると移行対象として報告する', () => {
    const { state } = fixture();
    const base = structuredClone(state.requirements);
    const current = state.requirements.entries[0];
    if (!current || current.kind === 'decision') throw new Error('fixture不足');
    delete current.scope;
    const result = evaluateCriteriaCoverage(state, {
      requirements: base,
      pending: undefined,
    });
    expect(result.scopeDeltas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'CRITERION_SCOPE_REMOVED',
          subject: ID,
        }),
      ]),
    );
  });

  it('両方の実行を検証した後に一方の実行登録を外すと回帰になる', () => {
    const { state, ledger, initial } = fixture();
    ledger.scenarios[0]?.cases.push(testCase(notifications, 'notify-failure'));
    state.scopedInput.registrations.push(registration('notify-failure'));
    const covered = evaluateCriteriaCoverage(state, initial);
    expect(covered.pending.ids).toEqual([]);
    state.scopedInput.registrations.pop();
    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: covered.pending,
    });
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'NEW_CRITERIA_PENDING',
          subject: `${ID} ${notifications}`,
        }),
      ]),
    );
  });

  it('新規ページを追加して契約を書き忘れると未分類の不足を拒否する', () => {
    const { state, inventory, initial } = fixture();
    const prior = evaluateCriteriaCoverage(state, initial);
    const target = 'page:src/app/new/page.tsx';
    inventory.nodes.push({
      id: target,
      kind: 'page',
      source: { file: 'src/app/new/page.tsx', line: 1, column: 1 },
      slots: [],
    });
    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: prior.pending,
    });
    expect(result.pending.scoped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ target, aspect: null }),
      ]),
    );
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'NEW_CRITERIA_PENDING',
          subject: `${ID} ${target}`,
        }),
      ]),
    );
  });

  it('同一画面でも必要な複数のvariantをすべて求める', () => {
    const { state, ledger, initial } = fixture();
    const requirement = ledger.contracts[0]?.requirements[0];
    if (!requirement) throw new Error('fixture不足');
    requirement.executions.push({ ...execution, variant: 'timeout' });
    requirement.commonCriteria?.[0]?.variants.push('timeout');
    const result = evaluateCriteriaCoverage(state, initial);
    expect(result.pending.scoped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          target: home,
          execution: expect.stringContaining('timeout'),
        }),
      ]),
    );
  });

  it('scope 付き要件を通常のsatisfiesで満たした扱いにしない', () => {
    const { state, initial } = fixture();
    state.caseLinks.push({
      id: ID,
      file: 'test.json',
      caseId: 'home-failure',
      layer: 'storybook',
      status: 'implemented',
    });
    expect(evaluateCriteriaCoverage(state, initial).issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'INVALID_CRITERIA_REFERENCE' }),
      ]),
    );
  });

  it('契約に存在しないvariantや適用と非適用の重複をstage時の参照検査で拒否する', () => {
    const { ledger } = fixture();
    const entry = ledger.contracts[0];
    const mapping = entry?.requirements[0]?.commonCriteria?.[0];
    if (!entry || !mapping) throw new Error('fixture不足');
    mapping.variants = ['unknown'];
    expect(() => parseLedger(ledger)).toThrow('variant');
    mapping.variants = ['failed'];
    entry.commonCriteriaNotApplicable = [
      { id: ID, reason: '対象外', reference: 'requirements-common.md' },
    ];
    expect(() => parseLedger(ledger)).toThrow('適用と非適用');
  });

  it('新規共通要件の初回非適用と既存共通要件の非適用追加を区別する', () => {
    const { ledger } = fixture();
    const entry = ledger.contracts[0];
    if (!entry) throw new Error('fixture不足');
    entry.requirements[0]?.commonCriteria?.splice(0);
    const base = structuredClone(ledger);
    entry.commonCriteriaNotApplicable = [
      {
        id: ID,
        reason: '画面は取得を行わない',
        reference: 'requirements-common.md',
      },
    ];
    expect(comparePolicy(base, ledger, new Set())).toEqual([]);
    expect(
      comparePolicy(base, ledger, new Set([ID])).map(({ kind }) => kind),
    ).toEqual(['COMMON_CRITERIA_EXEMPTION_CHANGED']);
  });

  it('共通要件を非適用へ変える場合は移行理由が必要な差分になる', () => {
    const { ledger } = fixture();
    const base = structuredClone(ledger);
    const entry = ledger.contracts[0];
    if (!entry) throw new Error('fixture不足');
    entry.requirements[0]?.commonCriteria?.splice(0);
    entry.commonCriteriaNotApplicable = [
      {
        id: ID,
        reason: '静的な画面に変わった',
        reference: 'requirements-common.md',
      },
    ];
    expect(
      comparePolicy(base, ledger, new Set()).map(({ kind }) => kind),
    ).toEqual(
      expect.arrayContaining([
        'COMMON_CRITERIA_REMOVED',
        'COMMON_CRITERIA_EXEMPTION_CHANGED',
      ]),
    );
  });
});
