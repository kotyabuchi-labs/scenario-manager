import { afterEach, describe, expect, it } from 'vitest';

import {
  CRITERIA_PENDING_PATH,
  checkCriteriaPending,
  evaluateCriteriaCoverage,
  readCriteriaComparison,
  serializeCriteriaPending,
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
const pending = (...ids: string[]) => ({
  schemaVersion: 2 as const,
  ids,
  scoped: [],
});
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
    expect(result.pending).toEqual(pending());
  });

  it('skipのテストはIDと位置を報告し、結び付きを作らない', () => {
    const repo = createGithubEventGit();
    repos.push(repo);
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
    expect(
      checkCriteriaPending(
        result,
        base.pending,
        serializeCriteriaPending(pending(ID)),
      ),
    ).toEqual([]);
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
    expect(
      checkCriteriaPending(
        result,
        base.pending,
        serializeCriteriaPending(result.pending),
      ),
    ).toEqual([]);
  });

  it('固定コミットに不足基準が無い初回は既存のactiveも不足に足せる', () => {
    const repo = createGithubEventGit();
    repos.push(repo);
    repo.write(REQUIREMENTS_FILE_FIXTURE, behaviorRequirementsFixture());
    const revision = repo.commit('要件定義書だけを保存');
    const state = stateFor(criterionFixture());
    repo.write(REQUIREMENTS_FILE_FIXTURE, '# 作業ツリーの変更');
    repo.write(CRITERIA_PENDING_PATH, serializeCriteriaPending(pending()));

    const base = readCriteriaComparison(repo.root, revision);

    expect(base.requirements.entries).toMatchObject([
      { id: ID, status: 'active' },
    ]);
    expect(base.pending).toBeUndefined();
    const result = evaluateCriteriaCoverage(state, base);
    expect(result.issues).toEqual([]);
    expect(result.pending).toEqual(pending(ID));
    expect(
      checkCriteriaPending(
        result,
        base.pending,
        serializeCriteriaPending(result.pending),
      ),
    ).toEqual([]);
  });

  it('現在の不足と異なる基準をIDと位置付きで拒否する', () => {
    const state = stateFor(criterionFixture());
    const base = { requirements: state.requirements, pending: pending(ID) };
    const result = evaluateCriteriaCoverage(state, base);
    const extra = 'sample.feature.other';

    expect(result.issues).toEqual([]);
    expect(
      checkCriteriaPending(
        result,
        base.pending,
        serializeCriteriaPending(pending(extra)),
      ),
    ).toEqual([
      {
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: extra,
        message: expect.stringContaining(CRITERIA_PENDING_PATH),
      },
      {
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: ID,
        message: expect.stringContaining(REQUIREMENTS_FILE_FIXTURE),
      },
    ]);
  });

  it('比較元のv1の不足基準は読み取れても現在の保存形式はv2を要求する', () => {
    const repo = createGithubEventGit();
    repos.push(repo);
    repo.write(REQUIREMENTS_FILE_FIXTURE, behaviorRequirementsFixture());
    const historical = { schemaVersion: 1, ids: [ID] };
    repo.write(CRITERIA_PENDING_PATH, JSON.stringify(historical));
    const base = readCriteriaComparison(
      repo.root,
      repo.commit('旧形式の不足基準'),
    );
    const result = evaluateCriteriaCoverage(stateFor(criterionFixture()), base);
    expect(base.pending).toEqual(historical);
    expect(result.pending).toEqual(pending(ID));
    expect(
      checkCriteriaPending(result, base.pending, JSON.stringify(historical)),
    ).toEqual([expect.objectContaining({ code: 'INVALID_CRITERIA_PENDING' })]);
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
    expect(checkCriteriaPending(result, undefined, undefined)).toEqual([
      {
        code: 'CRITERIA_PENDING_MISMATCH',
        subject: ID,
        message: expect.stringContaining(CRITERIA_PENDING_PATH),
      },
    ]);
    expect(
      checkCriteriaPending(
        result,
        undefined,
        serializeCriteriaPending(pending()),
      ),
    ).toEqual([]);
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
