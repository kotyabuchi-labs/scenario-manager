import { afterEach, describe, expect, it } from 'vitest';

import {
  CRITERIA_PENDING_DIR,
  checkCriteriaPending,
  criteriaPendingPath,
  evaluateCriteriaCoverage,
  readCriteriaComparison,
  readCriteriaPending,
  writeCriteriaPending,
} from './criteriaCoverage';
import { readCriteriaLinksFromFiles } from './criteriaLinks';
import {
  behaviorRequirementsFixture,
  CRITERIA_ID_FIXTURE,
  criterionFixture,
  emptyCriteriaState,
  REQUIREMENTS_FILE_FIXTURE,
} from './fixtures/criteria';
import { createGithubEventGit } from './fixtures/githubEventGit';

const ID = CRITERIA_ID_FIXTURE;
const CASE_FILE = 'e2e/ledger/scenarios/sample.json';
const TEST_FILE = 'src/example.test.ts';
const PENDING_FILE = criteriaPendingPath('sample');
const pending = (...ids: string[]) => ({ sample: ids });
const stateFor = (...entries: ReturnType<typeof criterionFixture>[]) => {
  const state = emptyCriteriaState();
  state.requirements.entries = entries;
  return state;
};
const caseLink = {
  caseId: 'sample-verify',
  id: ID,
  file: CASE_FILE,
  layer: 'integration',
  status: 'implemented',
} as const;
const testLink = {
  id: ID,
  file: TEST_FILE,
  line: 1,
  layer: 'unit',
  name: '項目を追加する',
} as const;
const repos: ReturnType<typeof createGithubEventGit>[] = [];

afterEach(() => {
  for (const repo of repos.splice(0)) repo.cleanup();
});

const createRepo = () => {
  const repo = createGithubEventGit();
  repos.push(repo);
  return repo;
};
/** 不足基準を作業ツリーに保存した状態で、現在の不足と照合する。 */
const checkSaved = (
  result: Parameters<typeof checkCriteriaPending>[1],
  saved: Parameters<typeof writeCriteriaPending>[1],
) => {
  const { root } = createRepo();
  writeCriteriaPending(root, saved);
  return checkCriteriaPending(root, result);
};

describe('criteria の結び付きと不足', () => {
  it.each([
    'missing',
    'retired',
    'planned',
  ] as const)('%s のIDを指すsatisfiesとmeta.criteriaを位置付きで拒否する', (status) => {
    const state =
      status === 'missing'
        ? stateFor()
        : stateFor(criterionFixture({ status }));
    state.caseLinks.push(caseLink);
    state.testLinks.links.push(testLink);

    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: pending(),
    });

    expect(result.issues).toEqual([
      {
        code: 'INVALID_CRITERIA_REFERENCE',
        subject: ID,
        message: expect.stringContaining(`${CASE_FILE}#${caseLink.caseId}`),
      },
      {
        code: 'INVALID_CRITERIA_REFERENCE',
        subject: ID,
        message: expect.stringContaining(`${TEST_FILE}:1`),
      },
    ]);
    expect(result.pending).toEqual({});
  });

  it('共通要件は入口ごとの台帳に任せ、直接の結び付けを拒否して不足に数えない', () => {
    const state = stateFor(criterionFixture({ scope: ['screen'] }));
    state.caseLinks.push(caseLink);

    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: pending(),
    });

    expect(result.issues).toEqual([
      {
        code: 'INVALID_CRITERIA_REFERENCE',
        subject: ID,
        message: expect.stringContaining('e2e/ledger/common-criteria'),
      },
    ]);
    expect(result.pending).toEqual({});
  });

  it('skipのテストはIDと位置を報告し、結び付きを作らない', () => {
    const repo = createRepo();
    repo.write(
      TEST_FILE,
      `it.skip('項目を追加する', { meta: { criteria: ['${ID}'] } }, () => {});`,
    );
    const state = stateFor(criterionFixture());
    const links = readCriteriaLinksFromFiles(repo.root, [TEST_FILE]);
    state.testLinks = {
      links: links.links.map((link) => ({ ...link, layer: 'unit' })),
      problems: links.problems,
    };
    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: pending(ID),
    });

    expect(result.issues).toEqual([
      {
        code: 'INVALID_CRITERIA_META',
        subject: `${TEST_FILE}:1`,
        message: expect.stringContaining(ID),
      },
    ]);
    expect(result.criteria[0]?.links).toEqual([]);
  });

  it.each([
    'invariant',
    'authorization',
  ] as const)('%s のunitとbrowserの結び付きを記録し、integrationでのみ満たす', (kind) => {
    const state = stateFor(criterionFixture({ kind }));
    state.testLinks.links.push(testLink);
    state.caseLinks.push({ ...caseLink, layer: 'browser' });
    const base = { requirements: state.requirements, pending: pending() };

    const result = evaluateCriteriaCoverage(state, base);

    expect(result.issues).toEqual([
      {
        code: 'NEW_CRITERIA_PENDING',
        subject: ID,
        message: expect.stringContaining(REQUIREMENTS_FILE_FIXTURE),
      },
    ]);
    expect(result.pending).toEqual(pending(ID));
    expect(result.criteria[0]).toMatchObject({
      links: [
        { ...caseLink, layer: 'browser', counts: false },
        { ...testLink, counts: false },
      ],
      layers: {
        browser: { links: 1, qualifying: 0 },
        unit: { links: 1, qualifying: 0 },
      },
    });

    state.caseLinks.push({ ...caseLink, caseId: 'sample-verify-db' });
    const covered = evaluateCriteriaCoverage(state, base);
    expect(covered.issues).toEqual([]);
    expect(covered.pending).toEqual(pending());
    expect(covered.criteria[0]?.layers.integration).toEqual({
      links: 1,
      qualifying: 1,
    });
  });

  it('plannedのcaseを数えず、unit-domとcomponentでbehaviorを満たす', () => {
    const state = stateFor(criterionFixture());
    state.caseLinks.push({ ...caseLink, status: 'planned' });
    const base = { requirements: state.requirements, pending: pending(ID) };

    const missing = evaluateCriteriaCoverage(state, base);
    expect(missing.issues).toEqual([]);
    expect(missing.pending).toEqual(pending(ID));
    expect(missing.criteria[0]?.links).toEqual([
      { ...caseLink, status: 'planned', counts: false },
    ]);

    state.testLinks.links.push(
      { ...testLink, layer: 'unit-dom' },
      { ...testLink, layer: 'component' },
    );
    const covered = evaluateCriteriaCoverage(state, base);
    expect(covered.issues).toEqual([]);
    expect(covered.pending).toEqual(pending());
    expect(covered.criteria[0]?.layers).toEqual({
      integration: { links: 1, qualifying: 0 },
      'unit-dom': { links: 1, qualifying: 1 },
      component: { links: 1, qualifying: 1 },
    });
  });

  it('既存のactiveから結び付きを外すと、不足基準を書き換えても拒否する', () => {
    const state = stateFor(criterionFixture());
    const base = { requirements: state.requirements, pending: pending() };
    state.caseLinks.push(caseLink);
    expect(evaluateCriteriaCoverage(state, base).pending).toEqual(pending());

    state.caseLinks.pop();
    const result = evaluateCriteriaCoverage(state, base);
    expect(result.issues).toEqual([
      {
        code: 'NEW_CRITERIA_PENDING',
        subject: ID,
        message: expect.stringContaining(REQUIREMENTS_FILE_FIXTURE),
      },
    ]);
    expect(checkSaved(result, pending(ID))).toEqual([]);
  });

  it('新しいactiveとplannedからactiveになったIDを同じ変更で不足に足せる', () => {
    const promoted = criterionFixture({
      id: 'sample.feature.remove',
      status: 'planned',
    });
    const state = stateFor(criterionFixture(), {
      ...promoted,
      status: 'active',
    });
    const base = {
      requirements: stateFor(promoted).requirements,
      pending: pending(),
    };

    const result = evaluateCriteriaCoverage(state, base);
    expect(result.issues).toEqual([]);
    expect(result.pending).toEqual(pending(ID, promoted.id));
    expect(checkSaved(result, result.pending)).toEqual([]);
  });

  it('固定コミットに不足基準が無い初回は既存のactiveも不足に足せる', () => {
    const repo = createRepo();
    repo.write(REQUIREMENTS_FILE_FIXTURE, behaviorRequirementsFixture());
    const revision = repo.commit('要件定義書だけを保存');
    const state = stateFor(criterionFixture());
    repo.write(REQUIREMENTS_FILE_FIXTURE, '# 作業ツリーの変更');
    writeCriteriaPending(repo.root, pending());

    const base = readCriteriaComparison(repo.root, revision);

    expect(base.requirements.entries).toMatchObject([
      { id: ID, status: 'active' },
    ]);
    expect(base.pending).toBeUndefined();
    const result = evaluateCriteriaCoverage(state, base);
    expect(result.issues).toEqual([]);
    expect(result.pending).toEqual(pending(ID));
    expect(checkSaved(result, result.pending)).toEqual([]);
  });

  it('現在の不足と異なる基準をIDと位置付きで拒否する', () => {
    const state = stateFor(criterionFixture());
    const base = { requirements: state.requirements, pending: pending(ID) };
    const result = evaluateCriteriaCoverage(state, base);
    const extra = 'sample.feature.other';

    expect(result.issues).toEqual([]);
    expect(checkSaved(result, pending(extra))).toEqual([
      {
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: extra,
        message: expect.stringContaining(PENDING_FILE),
      },
      {
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: ID,
        message: expect.stringContaining(REQUIREMENTS_FILE_FIXTURE),
      },
    ]);
  });

  it('activeがすべて満たされていても空の不足基準を保存する', () => {
    const state = stateFor(criterionFixture());
    state.caseLinks.push(caseLink);
    const result = evaluateCriteriaCoverage(state, {
      requirements: stateFor().requirements,
      pending: undefined,
    });

    expect(result.issues).toEqual([]);
    expect(result.pending).toEqual(pending());
    expect(checkSaved(result, {})).toEqual([
      {
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: PENDING_FILE,
        message: expect.stringContaining('不足基準がありません'),
      },
    ]);
    expect(checkSaved(result, pending())).toEqual([]);
  });

  it('不足を要件定義書ごとのファイルに分け、固定コミットからまとめて読み戻す', () => {
    const other = criterionFixture({
      id: 'other.feature.add',
      file: '.claude/requirements/requirements-other-topic.md',
    });
    const state = stateFor(criterionFixture(), other);
    const result = evaluateCriteriaCoverage(state, {
      requirements: stateFor().requirements,
      pending: undefined,
    });
    const expected = { 'other-topic': [other.id], sample: [ID] };
    expect(result.pending).toEqual(expected);

    const repo = createRepo();
    writeCriteriaPending(repo.root, result.pending);
    const revision = repo.commit('文書ごとの不足基準');
    expect(readCriteriaPending(repo.root)).toEqual(expected);
    expect(readCriteriaComparison(repo.root, revision).pending).toEqual(
      expected,
    );
  });

  it('比較元にその文書のファイルだけが無くても、既存のactiveの新しい不足を拒否する', () => {
    const state = stateFor(criterionFixture());
    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: { other: [] },
    });

    expect(result.issues).toEqual([
      {
        code: 'NEW_CRITERIA_PENDING',
        subject: ID,
        message: expect.stringContaining(REQUIREMENTS_FILE_FIXTURE),
      },
    ]);
  });

  it('比較元で別の文書のファイルにあった不足は、文書を移しても増加と扱わない', () => {
    const state = stateFor(criterionFixture());
    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: { other: [ID] },
    });

    expect(result.issues).toEqual([]);
    expect(result.pending).toEqual(pending(ID));
  });

  it('別の文書のファイルに書かれたIDと、対象の無い文書のファイルを拒否する', () => {
    const state = stateFor(criterionFixture());
    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: pending(ID),
    });

    expect(checkSaved(result, { removed: [ID], sample: [] })).toEqual([
      {
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: criteriaPendingPath('removed'),
        message: expect.stringContaining('active の criteria がありません'),
      },
      {
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: ID,
        message: expect.stringContaining(PENDING_FILE),
      },
    ]);
  });

  it('対象の無くなった文書のファイルだけを消す', () => {
    const { root } = createRepo();
    writeCriteriaPending(root, { removed: [ID], sample: [ID] });
    writeCriteriaPending(root, pending());
    expect(readCriteriaPending(root)).toEqual(pending());
  });

  it('読み込めない不足基準を拒否する', () => {
    const state = stateFor(criterionFixture());
    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: pending(ID),
    });
    const repo = createRepo();
    repo.write(PENDING_FILE, '{');
    expect(checkCriteriaPending(repo.root, result)).toEqual([
      {
        code: 'INVALID_CRITERIA_PENDING',
        subject: CRITERIA_PENDING_DIR,
        message: expect.stringContaining(PENDING_FILE),
      },
    ]);
  });

  it('要件定義書の書式違反を位置付きで拒否する', () => {
    const state = stateFor();
    const problem = {
      file: REQUIREMENTS_FILE_FIXTURE,
      line: 4,
      message: '見出しが無い',
    };
    state.requirements.problems.push(problem);

    const result = evaluateCriteriaCoverage(state, {
      requirements: stateFor().requirements,
      pending: undefined,
    });
    expect(result.issues).toEqual([
      {
        code: 'INVALID_REQUIREMENTS',
        subject: `${problem.file}:${problem.line}`,
        message: problem.message,
      },
    ]);
  });
});

describe('通常要件の検証条件', () => {
  const conditions = [
    { id: 'create', expectation: '作成すると通知が届く' },
    { id: 'edit', expectation: '編集すると通知が届く' },
  ];
  const setup = () => stateFor(criterionFixture({ conditions }));
  const check = (state: ReturnType<typeof setup>, missing: string[]) =>
    evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: pending(...missing),
    });
  it('同じ条件に2件結んでも、別の条件を不足として残す', () => {
    const state = setup();
    state.caseLinks.push({ ...caseLink, id: `${ID}#create` });
    state.testLinks.links.push({ ...testLink, id: `${ID}#create` });
    const result = check(state, [`${ID}#edit`]);
    expect(result.issues).toEqual([]);
    expect(result.pending).toEqual(pending(`${ID}#edit`));
    expect(result.criteria[0]?.checks.map((c) => c.verified)).toEqual([
      true,
      false,
    ]);
    state.testLinks.links.push({ ...testLink, id: `${ID}#edit` });
    expect(check(state, [`${ID}#edit`]).pending).toEqual(pending());
  });
  it('一部不足のまま確認済みの条件が失われると止める', () => {
    const state = setup();
    state.testLinks.links.push({ ...testLink, id: `${ID}#edit` });
    expect(check(state, [`${ID}#edit`]).issues).toContainEqual(
      expect.objectContaining({
        code: 'NEW_CRITERIA_PENDING',
        subject: `${ID}#create`,
      }),
    );
  });
  it('分ける前から不足だった親だけは条件別の不足に移せる', () => {
    const state = setup();
    const result = evaluateCriteriaCoverage(state, {
      requirements: stateFor(criterionFixture()).requirements,
      pending: pending(ID),
    });
    expect(result.issues).toEqual([]);
    expect(result.pending).toEqual(pending(`${ID}#create`, `${ID}#edit`));
  });
  it.each([
    ID,
    `${ID}#unknown`,
  ])('親だけの参照や未定義条件を、参照元の場所を付けて拒否する %s', (id) => {
    const state = setup();
    state.caseLinks.push({ ...caseLink, id });
    state.testLinks.links.push({ ...testLink, id });
    const invalid = check(state, [ID]).issues.filter(
      ({ code }) => code === 'INVALID_CRITERIA_REFERENCE',
    );
    expect(invalid.map(({ subject }) => subject)).toEqual([id, id]);
    expect(invalid[0]?.message).toContain(
      `${caseLink.file}#${caseLink.caseId} (satisfies): ${id} は`,
    );
    expect(invalid[1]?.message).toContain(
      `${testLink.file}:${testLink.line}: ${id} は`,
    );
  });
  it('必要な検証の層を条件ごとに守る', () => {
    const state = stateFor(criterionFixture({ conditions, kind: 'invariant' }));
    state.caseLinks.push({ ...caseLink, id: `${ID}#edit` });
    state.testLinks.links.push({ ...testLink, id: `${ID}#create` });
    expect(check(state, [`${ID}#create`]).pending).toEqual(
      pending(`${ID}#create`),
    );
  });

  it('全条件を結ぶと不足が消え、条件の削除には移行記録を求める', () => {
    const state = setup();
    for (const c of conditions)
      state.caseLinks.push({ ...caseLink, id: `${ID}#${c.id}` });
    expect(check(state, []).pending).toEqual(pending());
    const result = evaluateCriteriaCoverage(stateFor(criterionFixture()), {
      requirements: state.requirements,
      pending: pending(),
    });
    expect(result.downgraded.map((d) => d.id)).toEqual(
      conditions.map((c) => `${ID}#${c.id}`),
    );
  });

  it('検証済みの親を分けると、1条件でも確かめていれば残りを不足として記録できる', () => {
    const state = setup();
    state.testLinks.links.push({ ...testLink, id: `${ID}#create` });
    const result = evaluateCriteriaCoverage(state, {
      requirements: stateFor(criterionFixture()).requirements,
      pending: pending(),
    });
    expect(result.issues).toEqual([]);
    expect(result.pending).toEqual(pending(`${ID}#edit`));
  });
  it('分けたあとで気づいた条件は不足として足せるが、確認済みだった条件は不足に戻せない', () => {
    const state = stateFor(
      criterionFixture({
        conditions: [
          ...conditions,
          { id: 'remove', expectation: '削除すると通知が届く' },
        ],
      }),
    );
    state.testLinks.links.push({ ...testLink, id: `${ID}#create` });
    const result = evaluateCriteriaCoverage(state, {
      requirements: setup().requirements,
      pending: pending(),
    });
    expect(result.issues.map(({ code, subject }) => [code, subject])).toEqual([
      ['NEW_CRITERIA_PENDING', `${ID}#edit`],
    ]);
    expect(result.pending).toEqual(pending(`${ID}#edit`, `${ID}#remove`));
  });
  it('どの条件も確かめていなければ、分割しても検証済みの親を不足に戻せない', () => {
    const state = setup();
    const result = evaluateCriteriaCoverage(state, {
      requirements: stateFor(criterionFixture()).requirements,
      pending: pending(),
    });
    expect(
      result.issues
        .filter((i) => i.code === 'NEW_CRITERIA_PENDING')
        .map((i) => i.subject),
    ).toEqual(conditions.map((c) => `${ID}#${c.id}`));
  });
  it('条件のない通常要件に条件の参照を付けられない', () => {
    const state = stateFor(criterionFixture());
    state.caseLinks.push({ ...caseLink, id: `${ID}#extra` });
    const result = evaluateCriteriaCoverage(state, {
      requirements: state.requirements,
      pending: pending(ID),
    });
    expect(result.issues).toContainEqual(
      expect.objectContaining({ code: 'INVALID_CRITERIA_REFERENCE' }),
    );
    expect(result.pending).toEqual(pending(ID));
  });
});
