import { describe, expect, it } from 'vitest';

import {
  checkCommonPending,
  evaluateCommonCriteria,
  parseCommonTargets,
  serializeCommonPending,
} from './commonCriteria';
import {
  API_CRITERION,
  addIntegrationCase,
  applyConditions,
  commonStateFixture,
  HOME_API,
  noCommonBase,
  OPEN_BUTTON,
  OPERATION_CRITERION,
  OTHER_API,
  READ_AUTHORIZATION,
  SAVE_BUTTON,
} from './fixtures/commonCriteria';
import { criterionFixture } from './fixtures/criteria';

import type { CommonBase, CommonState, UnitEvidence } from './commonCriteria';

const judgement = {
  reason: '読み取り専用',
  reference: 'src/app/home/page.tsx',
};
const unit = (
  id: string,
  layer: UnitEvidence['layer'] = 'unit',
): UnitEvidence => ({ id, layer, file: 'src/lib/user.test.ts', line: 3 });
const evaluate = (state: CommonState, base = noCommonBase()) =>
  evaluateCommonCriteria(state, base);
/** いまの状態をそのまま比較元にする。 */
const asBase = (state: CommonState): CommonBase =>
  structuredClone({
    requirements: state.requirements,
    targets: state.targets,
    pending: evaluate(state).pending,
  });
const messages = (state: CommonState, base?: CommonBase) =>
  evaluate(state, base).issues.map(
    ({ subject, message }) => `${subject}: ${message}`,
  );

describe('共通要件の不足', () => {
  it('条件を決めていない要件を、対象ごとの不足にする', () => {
    const { pending, issues } = evaluate(commonStateFixture());
    expect(issues).toEqual([]);
    expect(pending.targets).toEqual({
      [HOME_API]: [API_CRITERION],
      [OTHER_API]: [API_CRITERION],
      [SAVE_BUTTON]: [OPERATION_CRITERION],
    });
  });

  it('判定の無い対象も不足にする', () => {
    const state = commonStateFixture();
    state.targets = state.targets.filter(({ target }) => target !== OTHER_API);
    expect(evaluate(state).pending.targets[OTHER_API]).toEqual([API_CRITERION]);
  });

  it('確かめた条件だけを不足から外し、もう片方の対象の不足は残す', () => {
    const state = commonStateFixture();
    addIntegrationCase(state, 'home-failure', HOME_API, ['db', 'auth']);
    applyConditions(state, HOME_API, API_CRITERION, {
      db: [{ case: 'home-failure', variants: ['db'] }],
      auth: [],
    });
    const { pending, issues } = evaluate(state);
    expect(issues).toEqual([]);
    expect(pending.targets[HOME_API]).toEqual([`${API_CRITERION}#auth`]);
    expect(pending.targets[OTHER_API]).toEqual([API_CRITERION]);
  });

  it('非適用と免除は不足にしない', () => {
    const state = commonStateFixture();
    state.targets = [
      ...state.targets.filter(({ target }) => target !== OTHER_API),
      {
        target: OTHER_API,
        criteria: [{ id: API_CRITERION, notApplicable: judgement }],
      },
    ];
    const { pending, rows } = evaluate(state);
    expect(Object.keys(pending.targets)).toEqual([HOME_API, SAVE_BUTTON]);
    expect(
      rows
        .filter(({ target }) => [OTHER_API, OPEN_BUTTON].includes(target))
        .map(({ target, judgement: value, reason }) => [target, value, reason]),
    ).toEqual([
      [OTHER_API, 'not-applicable', judgement.reason],
      [OPEN_BUTTON, 'exempt', '開くだけ'],
    ]);
  });

  it('planned の要件は判定を求めない', () => {
    const state = commonStateFixture();
    state.requirements = [
      criterionFixture({
        id: API_CRITERION,
        scope: ['http-api'],
        status: 'planned',
      }),
    ];
    state.targets = [];
    expect(evaluate(state).pending.targets).toEqual({});
  });
});

describe('UT の証拠', () => {
  it('その対象だけを指す UT で条件を満たす', () => {
    const state = commonStateFixture();
    state.units = [unit('home-unavailable')];
    applyConditions(state, HOME_API, API_CRITERION, {
      db: [{ unit: 'home-unavailable' }],
    });
    const { pending, issues } = evaluate(state);
    expect(issues).toEqual([]);
    expect(pending.targets[HOME_API]).toBeUndefined();
  });

  it('2つの対象が共有する UT だけでは、どちらの条件も満たさない', () => {
    const state = commonStateFixture();
    state.units = [unit('shared')];
    for (const target of [HOME_API, OTHER_API])
      applyConditions(state, target, API_CRITERION, {
        db: [{ unit: 'shared' }],
      });
    const { pending } = evaluate(state);
    expect(pending.targets[HOME_API]).toEqual([`${API_CRITERION}#db`]);
    expect(pending.targets[OTHER_API]).toEqual([`${API_CRITERION}#db`]);
  });

  it('共有する UT に配線の UT を足した対象だけが条件を満たす', () => {
    const state = commonStateFixture();
    state.units = [unit('shared'), unit('home-wiring')];
    applyConditions(state, HOME_API, API_CRITERION, {
      db: [{ unit: 'shared' }, { unit: 'home-wiring' }],
    });
    applyConditions(state, OTHER_API, API_CRITERION, {
      db: [{ unit: 'shared' }],
    });
    const { pending } = evaluate(state);
    expect(pending.targets[HOME_API]).toBeUndefined();
    expect(pending.targets[OTHER_API]).toEqual([`${API_CRITERION}#db`]);
  });

  it.each([
    'authorization',
    'invariant',
  ] as const)('%s は統合テストの証拠が無いと満たさない', (kind) => {
    const state = commonStateFixture();
    state.requirements = [
      criterionFixture({ id: READ_AUTHORIZATION, kind, scope: ['http-api'] }),
    ];
    state.targets = [];
    state.units = [unit('home-wiring')];
    addIntegrationCase(state, 'home-deny', HOME_API, ['other-user']);
    applyConditions(state, HOME_API, READ_AUTHORIZATION, {
      denied: [{ unit: 'home-wiring' }],
    });
    expect(evaluate(state).pending.targets[HOME_API]).toEqual([
      `${READ_AUTHORIZATION}#denied`,
    ]);
    applyConditions(state, HOME_API, READ_AUTHORIZATION, {
      denied: [
        { unit: 'home-wiring' },
        { case: 'home-deny', variants: ['other-user'] },
      ],
    });
    expect(evaluate(state).pending.targets[HOME_API]).toBeUndefined();
  });

  it('存在しない ID・複数のテストに書かれた ID・使われない ID を拒否する', () => {
    const state = commonStateFixture();
    state.units = [unit('twice'), unit('twice'), unit('unused')];
    applyConditions(state, HOME_API, API_CRITERION, {
      db: [{ unit: 'missing' }],
      auth: [{ unit: 'twice' }],
    });
    const { issues, pending } = evaluate(state);
    expect(issues.map(({ subject }) => subject).sort()).toEqual([
      `${HOME_API} ${API_CRITERION}#auth`,
      `${HOME_API} ${API_CRITERION}#db`,
      'unused',
    ]);
    // 特定できないテストは証拠にもしない。
    expect(pending.targets[HOME_API]).toEqual([
      `${API_CRITERION}#auth`,
      `${API_CRITERION}#db`,
    ]);
  });
});

describe('case の証拠', () => {
  const prepare = () => {
    const state = commonStateFixture();
    const item = addIntegrationCase(state, 'home-failure', HOME_API, ['db']);
    applyConditions(state, HOME_API, API_CRITERION, {
      db: [{ case: 'home-failure', variants: ['db'] }],
    });
    return { state, item };
  };

  it('対象と実行条件が合う登録済みの case は受け入れる', () => {
    expect(evaluate(prepare().state).issues).toEqual([]);
  });

  it.each([
    [
      '存在しない case',
      ({ state }) => {
        state.ledger.scenarios = [];
      },
    ],
    [
      '存在しない variant',
      ({ item }) => {
        for (const execution of item.executions) execution.variant = 'auth';
      },
    ],
    [
      '実行登録が無い case',
      ({ state }) => {
        state.registrations = [];
      },
    ],
    [
      '未実装の case',
      ({ item }) => {
        item.status = 'planned';
      },
    ],
    [
      'その対象を確かめない case',
      ({ item }) => {
        for (const check of item.checks) check.target = OTHER_API;
      },
    ],
  ] satisfies [
    string,
    (input: ReturnType<typeof prepare>) => void,
  ][])('%s を拒否し、証拠に数えない', (_name, change) => {
    const input = prepare();
    change(input);
    const { issues, pending } = evaluate(input.state);
    expect(issues.map(({ subject }) => subject)).toEqual([
      `${HOME_API} ${API_CRITERION}#db`,
    ]);
    expect(pending.targets[HOME_API]).toEqual([`${API_CRITERION}#db`]);
  });
});

describe('判定と免除の誤り', () => {
  it('一覧に無い対象を拒否する', () => {
    const state = commonStateFixture();
    state.targets.push({
      target: 'api:removed',
      criteria: [{ id: API_CRITERION, notApplicable: judgement }],
    });
    expect(messages(state)).toEqual([expect.stringContaining('api:removed: ')]);
  });

  it('入口の種類が合わない要件を拒否する', () => {
    const state = commonStateFixture();
    applyConditions(state, HOME_API, OPERATION_CRITERION, {});
    expect(messages(state)).toEqual([
      expect.stringContaining(`${HOME_API} ${OPERATION_CRITERION}: `),
    ]);
  });

  it('有効でない要件への判定を拒否する', () => {
    const state = commonStateFixture();
    state.requirements = state.requirements.map((entry) =>
      entry.id === OPERATION_CRITERION && entry.kind !== 'decision'
        ? { ...entry, status: 'retired' as const }
        : entry,
    );
    state.targets = state.targets.filter(
      ({ target }) => target !== OPEN_BUTTON,
    );
    expect(messages(state)).toEqual([
      expect.stringContaining(`${SAVE_BUTTON} ${OPERATION_CRITERION}: `),
    ]);
  });

  it('画面操作でない対象の免除を拒否する', () => {
    const state = commonStateFixture();
    state.targets = [
      ...state.targets.filter(({ target }) => target !== HOME_API),
      { target: HOME_API, exempt: judgement },
    ];
    expect(messages(state)).toEqual([expect.stringContaining(`${HOME_API}: `)]);
    expect(evaluate(state).pending.targets[HOME_API]).toEqual([API_CRITERION]);
  });

  it('通信先が分かっている画面操作の免除を拒否する', () => {
    const state = commonStateFixture();
    state.targets = [
      ...state.targets.filter(({ target }) => target !== SAVE_BUTTON),
      { target: SAVE_BUTTON, exempt: judgement },
    ];
    expect(messages(state)).toEqual([
      expect.stringContaining(`${SAVE_BUTTON}: `),
    ]);
  });

  it('画面の移動だけの操作は免除できる', () => {
    const state = commonStateFixture();
    for (const { id, branches } of state.inventory.surfaceAnalysis.bindings)
      if (id === OPEN_BUTTON)
        for (const branch of branches)
          branch.resolution = {
            kind: 'resolved',
            targetIds: ['page:src/app/other/page.tsx'],
          };
    expect(messages(state)).toEqual([]);
  });

  it('同じ対象の重複を拒否する', () => {
    const entry = { target: HOME_API, exempt: judgement };
    expect(() => parseCommonTargets([entry, entry])).toThrow('重複');
  });

  it('同じ要件の重複を拒否する', () => {
    const criterion = { id: API_CRITERION, notApplicable: judgement };
    expect(() =>
      parseCommonTargets([
        { target: HOME_API, criteria: [criterion, criterion] },
      ]),
    ).toThrow('重複');
  });

  it('同じ条件の重複を拒否する', () => {
    const condition = { id: 'db', expectation: '503', evidence: [] };
    expect(() =>
      parseCommonTargets([
        {
          target: HOME_API,
          criteria: [{ id: API_CRITERION, conditions: [condition, condition] }],
        },
      ]),
    ).toThrow('重複');
  });

  it.each([
    [
      '適用と非適用',
      {
        target: HOME_API,
        criteria: [
          { id: API_CRITERION, conditions: [], notApplicable: judgement },
        ],
      },
    ],
    [
      '免除と個別の判定',
      {
        target: OPEN_BUTTON,
        exempt: judgement,
        criteria: [{ id: OPERATION_CRITERION, conditions: [] }],
      },
    ],
  ])('%sを同時に書けない', (_name, entry) => {
    expect(() => parseCommonTargets([entry])).toThrow();
  });
});

describe('比較元との比較', () => {
  const verified = () => {
    const state = commonStateFixture();
    addIntegrationCase(state, 'home-failure', HOME_API, ['db']);
    applyConditions(state, HOME_API, API_CRITERION, {
      db: [{ case: 'home-failure', variants: ['db'] }],
    });
    return state;
  };

  it('変えていなければ何も報告しない', () => {
    const state = verified();
    const result = evaluate(state, asBase(state));
    expect(result.issues).toEqual([]);
    expect(result.narrowed).toEqual([]);
  });

  it('満たしていた条件が不足になると止める', () => {
    const state = verified();
    const base = asBase(state);
    applyConditions(state, HOME_API, API_CRITERION, { db: [] });
    expect(evaluate(state, base).issues).toEqual([
      expect.objectContaining({
        code: 'NEW_COMMON_CRITERIA_PENDING',
        subject: `${HOME_API} ${API_CRITERION}#db`,
      }),
    ]);
  });

  it('条件が未定だった要件は、条件を決めても新しい不足にしない', () => {
    const state = commonStateFixture();
    const base = asBase(state);
    applyConditions(state, HOME_API, API_CRITERION, { db: [], auth: [] });
    expect(evaluate(state, base).issues).toEqual([]);
  });

  it('既にある要件に、判定の無い新しい対象が増えると止める', () => {
    const state = commonStateFixture();
    const base = asBase(state);
    state.inventory.nodes.push({
      id: 'api:new',
      kind: 'api',
      source: { file: 'src/app/api/new/route.ts', line: 1, column: 1 },
      slots: [],
    });
    expect(evaluate(state, base).issues).toEqual([
      expect.objectContaining({
        code: 'NEW_COMMON_CRITERIA_PENDING',
        subject: `api:new ${API_CRITERION}`,
      }),
    ]);
  });

  const rename = (state: CommonState, from: string, to: string) => {
    for (const node of state.inventory.nodes)
      if (node.id === from) node.id = to;
    for (const entry of state.targets)
      if (entry.target === from) entry.target = to;
  };

  it('入口の名前が変わっても、判定を移せば不足を引き継ぐ', () => {
    const state = commonStateFixture();
    const base = asBase(state);
    rename(state, HOME_API, 'api:renamed');
    expect(evaluate(state, base).issues).toEqual([]);
  });

  it('1つの入口が消えても、引き継げる新しい入口は1つだけにする', () => {
    const state = commonStateFixture();
    const base = asBase(state);
    rename(state, HOME_API, 'api:renamed');
    state.inventory.nodes.push({
      id: 'api:zzz',
      kind: 'api',
      source: { file: 'src/app/api/zzz/route.ts', line: 1, column: 1 },
      slots: [],
    });
    expect(evaluate(state, base).issues).toEqual([
      expect.objectContaining({ subject: `api:zzz ${API_CRITERION}` }),
    ]);
  });

  it('名前が変わった入口で、満たしていた条件が不足になると止める', () => {
    const state = verified();
    const base = asBase(state);
    rename(state, HOME_API, 'api:renamed');
    applyConditions(state, 'api:renamed', API_CRITERION, { db: [] });
    expect(evaluate(state, base).issues).toEqual([
      expect.objectContaining({ subject: `api:renamed ${API_CRITERION}#db` }),
    ]);
  });

  it('種類の違う入口の不足は引き継がない', () => {
    const state = commonStateFixture();
    const base = asBase(state);
    state.targets = state.targets.filter(({ target }) => target !== HOME_API);
    for (const node of state.inventory.nodes)
      if (node.id === HOME_API) {
        node.id = 'rpc:home';
        node.kind = 'rpc';
      }
    for (const list of [state.requirements, base.requirements])
      for (const entry of list)
        if (entry.id === API_CRITERION && entry.kind !== 'decision')
          entry.scope = ['http-api', 'server-read'];
    expect(evaluate(state, base).issues).toEqual([
      expect.objectContaining({ subject: `rpc:home ${API_CRITERION}` }),
    ]);
  });

  it('既にある入口に後から気づいた条件は、不足として記録できる', () => {
    const state = verified();
    const base = asBase(state);
    applyConditions(state, HOME_API, API_CRITERION, {
      db: [{ case: 'home-failure', variants: ['db'] }],
      auth: [],
    });
    const result = evaluate(state, base);
    expect(result.issues).toEqual([]);
    expect(result.pending.targets[HOME_API]).toEqual([`${API_CRITERION}#auth`]);
  });

  it('要件の scope を広げて当てはまるようになった入口は、不足として記録できる', () => {
    const state = commonStateFixture();
    const layout = 'layout:src/app/layout.tsx';
    state.inventory.nodes.push({
      id: layout,
      kind: 'layout',
      source: { file: 'src/app/layout.tsx', line: 1, column: 1 },
      slots: [],
    });
    const base = asBase(state);
    for (const entry of state.requirements)
      if (entry.id === API_CRITERION && entry.kind !== 'decision')
        entry.scope = ['http-api', 'screen'];
    const result = evaluate(state, base);
    expect(result.issues).toEqual([]);
    expect(result.pending.targets[layout]).toEqual([API_CRITERION]);
  });

  it.each([
    ['scope を外す', { kind: 'authorization', scope: undefined }],
    ['scope を狭める', { kind: 'authorization', scope: ['http-api'] }],
    [
      '統合テストが要らない種類に変える',
      { kind: 'constraint', scope: ['http-api', 'server-read'] },
    ],
  ] satisfies [
    string,
    Parameters<typeof criterionFixture>[0],
  ][])('要件の%sと、移行の理由を求める', (_name, change) => {
    const state = commonStateFixture();
    const others = state.requirements;
    state.requirements = [
      ...others,
      criterionFixture({
        id: READ_AUTHORIZATION,
        kind: 'authorization',
        scope: ['http-api', 'server-read'],
      }),
    ];
    const base = asBase(state);
    state.requirements = [
      ...others,
      criterionFixture({ id: READ_AUTHORIZATION, ...change }),
    ];
    expect(evaluate(state, base).narrowed).toEqual([
      expect.objectContaining({
        kind: 'COMMON_CRITERION_NARROWED',
        subject: READ_AUTHORIZATION,
      }),
    ]);
  });

  it('要件の scope を広げるときは、移行の理由を求めない', () => {
    const state = commonStateFixture();
    const base = asBase(state);
    for (const entry of state.requirements)
      if (entry.id === API_CRITERION && entry.kind !== 'decision')
        entry.scope = ['http-api', 'background'];
    expect(evaluate(state, base).narrowed).toEqual([]);
  });

  it('入口の種類が変わって当てはまらなくなった判定は、理由なしで消せる', () => {
    const state = commonStateFixture();
    state.requirements.push(
      criterionFixture({ id: READ_AUTHORIZATION, scope: ['server-write'] }),
    );
    applyConditions(state, HOME_API, READ_AUTHORIZATION, { db: [] });
    const base = asBase(state);
    state.targets = state.targets.filter(({ target }) => target !== HOME_API);
    state.ledger.contracts.push({
      target: HOME_API,
      classification: 'read',
      requirements: [],
      notApplicable: [],
    });
    expect(evaluate(state, base).narrowed).toEqual([]);
  });

  it('新しい共通要件の不足は記録できる', () => {
    const state = commonStateFixture();
    const base = asBase(state);
    state.requirements.push(
      criterionFixture({ id: 'common.error.added', scope: ['http-api'] }),
    );
    expect(evaluate(state, base).issues).toEqual([]);
  });

  it.each([
    [
      '条件を外す',
      (state) => {
        applyConditions(state, HOME_API, API_CRITERION, {});
      },
      [],
    ],
    [
      '非適用に変える',
      (state) => {
        state.targets = [
          ...state.targets.filter(({ target }) => target !== HOME_API),
          {
            target: HOME_API,
            criteria: [{ id: API_CRITERION, notApplicable: judgement }],
          },
        ];
      },
      'not-applicable',
    ],
    [
      '判定を消す',
      (state) => {
        state.targets = state.targets.filter(
          ({ target }) => target !== HOME_API,
        );
      },
      null,
    ],
  ] satisfies [
    string,
    (state: CommonState) => void,
    unknown,
  ][])('適用していた要件の%sと、移行の理由を求める', (_name, change, after) => {
    const state = verified();
    const base = asBase(state);
    change(state);
    expect(evaluate(state, base).narrowed).toEqual([
      expect.objectContaining({
        kind: 'COMMON_CRITERION_NARROWED',
        subject: `${HOME_API} ${API_CRITERION}`,
        before: ['db'],
        after,
      }),
    ]);
  });

  it('適用していた画面操作を免除に変えると、移行の理由を求める', () => {
    const state = commonStateFixture();
    const base = asBase(state);
    for (const { id, branches } of state.inventory.surfaceAnalysis.bindings)
      if (id === SAVE_BUTTON)
        for (const branch of branches) branch.resolution = { kind: 'local' };
    state.targets = [
      ...state.targets.filter(({ target }) => target !== SAVE_BUTTON),
      { target: SAVE_BUTTON, exempt: judgement },
    ];
    expect(evaluate(state, base).narrowed).toEqual([
      expect.objectContaining({
        subject: `${SAVE_BUTTON} ${OPERATION_CRITERION}`,
        after: 'exempt',
      }),
    ]);
  });

  it('入口そのものを消したときは、移行の理由を求めない', () => {
    const state = verified();
    const base = asBase(state);
    state.inventory.nodes = state.inventory.nodes.filter(
      ({ id }) => id !== HOME_API,
    );
    state.targets = state.targets.filter(({ target }) => target !== HOME_API);
    const result = evaluate(state, base);
    expect(result.issues).toEqual([]);
    expect(result.narrowed).toEqual([]);
  });
});

describe('保存した不足の照合', () => {
  const pending = {
    schemaVersion: 1 as const,
    targets: { [HOME_API]: [API_CRITERION], [OTHER_API]: [API_CRITERION] },
  };

  it('一致していれば何も報告しない', () => {
    expect(
      checkCommonPending(pending, serializeCommonPending(pending)),
    ).toEqual([]);
  });

  it('不足が無く保存物も無ければ何も報告しない', () => {
    expect(
      checkCommonPending({ schemaVersion: 1, targets: {} }, undefined),
    ).toEqual([]);
  });

  it('記録の漏れと、もう無い不足を対象ごとに報告する', () => {
    const saved = serializeCommonPending({
      schemaVersion: 1,
      targets: {
        [HOME_API]: [API_CRITERION, `${API_CRITERION}#db`],
      },
    });
    expect(
      checkCommonPending(pending, saved).map(({ code, subject }) => [
        code,
        subject,
      ]),
    ).toEqual([
      ['COMMON_CRITERIA_PENDING_MISMATCH', `${HOME_API} ${API_CRITERION}#db`],
      ['COMMON_CRITERIA_PENDING_MISMATCH', `${OTHER_API} ${API_CRITERION}`],
    ]);
  });

  it('壊れた保存物を拒否する', () => {
    expect(checkCommonPending(pending, '{')).toEqual([
      expect.objectContaining({ code: 'INVALID_COMMON_CRITERIA_PENDING' }),
    ]);
  });
});
