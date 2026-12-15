import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  decideE2eToolsScope,
  E2E_TOOLS_TEST_RANGE,
  e2eToolsArguments,
  verifyRelatedResults,
} from './e2eToolsScope';
import vitestConfig from './vitest.config';

import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { E2eToolsFullReason, E2eToolsScope } from './e2eToolsScope';
import type { GitChangedPath } from './gitSnapshotSchema';

const DECLARED_TESTS = [
  'scripts/e2e/criteriaLinks.test.ts',
  'scripts/e2e/extractors/surfaces.test.ts',
];
const RUNTIME_INPUT = 'styled-system/css/index.mjs';
const RELATED_SCOPE = {
  scope: 'related',
  sources: ['src/a.ts'],
  runtimeInputs: [RUNTIME_INPUT],
  declaredTests: DECLARED_TESTS,
} satisfies E2eToolsScope;
const FULL_ARGS = ['run', '--config', 'scripts/e2e/vitest.config.ts'];
const FULL_SCOPE: E2eToolsScope = {
  scope: 'full',
  reason: 'EMPTY_DIFF',
  paths: [],
};

const modified = (
  newPath: string,
  origin: GitChangedPath['origin'] = 'unstaged',
): GitChangedPath => ({ origin, status: 'M', newPath });

const decide = (
  changedPaths: readonly GitChangedPath[],
  options: Partial<
    Pick<
      Parameters<typeof decideE2eToolsScope>[0],
      'mode' | 'forceFull' | 'reasons'
    >
  > = {},
) =>
  decideE2eToolsScope({
    changedPaths,
    reasons: [],
    forceFull: false,
    mode: 'local',
    declaredTests: DECLARED_TESTS,
    ...options,
  });

describe('E2E_TOOLS_TEST_RANGE', () => {
  it('scripts/e2e/vitest.config.ts の include・exclude と同じ範囲を表す', () => {
    expect(vitestConfig.test?.include).toEqual([E2E_TOOLS_TEST_RANGE.include]);
    expect(vitestConfig.test?.exclude).toEqual([E2E_TOOLS_TEST_RANGE.exclude]);
  });
});

describe('decideE2eToolsScope', () => {
  it.each<{ title: string; changes: GitChangedPath[]; sources: string[] }>([
    {
      title: 'src の更新',
      changes: [modified('src/a.ts')],
      sources: ['src/a.ts'],
    },
    {
      title: 'src と docs の更新',
      changes: [modified('src/a.ts'), modified('docs/a.md')],
      sources: ['src/a.ts'],
    },
    {
      title: 'docs だけの更新',
      changes: [modified('docs/a.md')],
      sources: [],
    },
    {
      title: 'docs から src へのリネーム',
      changes: [
        {
          origin: 'staged',
          status: 'R',
          oldPath: 'docs/a.md',
          newPath: 'src/a.ts',
        },
      ],
      sources: ['src/a.ts'],
    },
    {
      title: 'src 内のコピー',
      changes: [
        {
          origin: 'staged',
          status: 'C',
          oldPath: 'src/a.ts',
          newPath: 'src/b.ts',
        },
      ],
      sources: ['src/b.ts'],
    },
    {
      title: 'src の追加とファイル種別の変更',
      changes: [
        { origin: 'untracked', status: 'A', newPath: 'src/b.ts' },
        { origin: 'committed', status: 'T', newPath: 'src/a.ts' },
      ],
      sources: ['src/a.ts', 'src/b.ts'],
    },
    {
      title: 'committed と unstaged に同じ src の更新',
      changes: [modified('src/a.ts', 'committed'), modified('src/a.ts')],
      sources: ['src/a.ts'],
    },
  ])('$title を related に絞る', ({ changes, sources }) => {
    expect(decide(changes)).toEqual({
      scope: 'related',
      sources,
      runtimeInputs: [],
      declaredTests: DECLARED_TESTS,
    });
  });

  it.each<{
    title: string;
    changes: GitChangedPath[];
    reason: E2eToolsFullReason;
    paths: string[];
  }>([
    {
      title: 'src と e2e の更新',
      changes: [modified('src/a.ts'), modified('e2e/a.spec.ts')],
      reason: 'OUTSIDE_SCOPE',
      paths: ['e2e/a.spec.ts'],
    },
    {
      title: '範囲外から src へのリネーム',
      changes: [
        {
          origin: 'staged',
          status: 'R',
          oldPath: '.claude/a.md',
          newPath: 'src/a.md',
        },
      ],
      reason: 'OUTSIDE_SCOPE',
      paths: ['.claude/a.md'],
    },
    {
      title: 'src から範囲外へのリネーム',
      changes: [
        {
          origin: 'staged',
          status: 'R',
          oldPath: 'src/a.ts',
          newPath: 'e2e/a.ts',
        },
      ],
      reason: 'OUTSIDE_SCOPE',
      paths: ['e2e/a.ts'],
    },
    {
      title: 'src の削除',
      changes: [{ origin: 'unstaged', status: 'D', oldPath: 'src/a.ts' }],
      reason: 'SOURCE_REMOVED',
      paths: ['src/a.ts'],
    },
    {
      title: 'src 内のリネーム',
      changes: [
        {
          origin: 'staged',
          status: 'R',
          oldPath: 'src/a.ts',
          newPath: 'src/b.ts',
        },
      ],
      reason: 'SOURCE_REMOVED',
      paths: ['src/a.ts'],
    },
    {
      title: 'committed で追加し unstaged で削除',
      changes: [
        { origin: 'committed', status: 'A', newPath: 'src/a.ts' },
        { origin: 'unstaged', status: 'D', oldPath: 'src/a.ts' },
      ],
      reason: 'SOURCE_REMOVED',
      paths: ['src/a.ts'],
    },
    { title: '空の差分', changes: [], reason: 'EMPTY_DIFF', paths: [] },
  ])('$title で全件にする', ({ changes, reason, paths }) => {
    expect(decide(changes)).toEqual({ scope: 'full', reason, paths });
  });

  it('forceFull を CI・snapshot の理由・範囲外の差分より優先する', () => {
    expect(
      decide([modified('package.json')], {
        forceFull: true,
        mode: 'ci',
        reasons: [
          { code: 'DEPENDENCY_INPUT_CHANGED', paths: ['package.json'] },
        ],
      }),
    ).toEqual({ scope: 'full', reason: 'FORCED', paths: [] });
  });

  it('CI では src の更新だけでも全件にする', () => {
    expect(decide([modified('src/a.ts')], { mode: 'ci' })).toEqual({
      scope: 'full',
      reason: 'CI',
      paths: [],
    });
  });

  it('src の更新と版管理外の実入力を related に渡す', () => {
    const tokens = 'styled-system/tokens/index.mjs';
    expect(
      decide([modified('src/a.ts')], {
        reasons: [
          { code: 'UNVERSIONED_RUNTIME_INPUT', paths: [tokens, RUNTIME_INPUT] },
          { code: 'UNVERSIONED_RUNTIME_INPUT', paths: [RUNTIME_INPUT] },
        ],
      }),
    ).toEqual({
      scope: 'related',
      sources: ['src/a.ts'],
      runtimeInputs: [RUNTIME_INPUT, tokens],
      declaredTests: DECLARED_TESTS,
    });
  });

  it('版管理外の実入力があっても、依存入力の変更だけを全件の理由にする', () => {
    expect(
      decide([modified('src/x/package.json')], {
        reasons: [
          { code: 'UNVERSIONED_RUNTIME_INPUT', paths: [RUNTIME_INPUT] },
          { code: 'DEPENDENCY_INPUT_CHANGED', paths: ['src/x/package.json'] },
        ],
      }),
    ).toEqual({
      scope: 'full',
      reason: 'SNAPSHOT_REASON',
      paths: ['src/x/package.json'],
    });
  });

  it.each([
    'e2e/.local/override.ts',
    'scripts/e2e/local.test.ts',
    'src/generated/local.ts',
  ])('styled-system 以外の版管理外の実入力 %s があれば全件にする', (path) => {
    expect(
      decide([modified('src/a.ts')], {
        reasons: [
          { code: 'UNVERSIONED_RUNTIME_INPUT', paths: [RUNTIME_INPUT, path] },
        ],
      }),
    ).toEqual({
      scope: 'full',
      reason: 'UNVERSIONED_OUTSIDE_SCOPE',
      paths: [path],
    });
  });

  it('related に渡すパスの合計が24,000文字までは related、超えたら全件にする', () => {
    // 1件あたり 'styled-system/file-NNNN.mjs'（27文字）と区切りの1文字。宣言テストの分を引いて上限ちょうどにする。
    const declaredLength = DECLARED_TESTS.reduce(
      (total, path) => total + path.length + 1,
      0,
    );
    const source = 'src/a.ts';
    const perInput = 'styled-system/file-0000.mjs'.length + 1;
    const fitting = Math.floor(
      (24_000 - declaredLength - (source.length + 1)) / perInput,
    );
    const inputs = Array.from(
      { length: fitting + 1 },
      (_, index) => `styled-system/file-${String(index).padStart(4, '0')}.mjs`,
    );
    const at = (count: number) =>
      decide([modified(source)], {
        reasons: [
          { code: 'UNVERSIONED_RUNTIME_INPUT', paths: inputs.slice(0, count) },
        ],
      });
    expect(at(fitting)).toMatchObject({ scope: 'related' });
    expect(at(fitting + 1)).toEqual({
      scope: 'full',
      reason: 'TOO_MANY_INPUTS',
      paths: [source, ...inputs.slice(0, 19)],
    });
  });

  it('空の差分では版管理外の実入力があっても全件にする', () => {
    expect(
      decide([], {
        reasons: [
          { code: 'UNVERSIONED_RUNTIME_INPUT', paths: [RUNTIME_INPUT] },
        ],
      }),
    ).toEqual({ scope: 'full', reason: 'EMPTY_DIFF', paths: [] });
  });

  it('src のパスが多く合計が上限を超えたら全件にする', () => {
    const paths = Array.from(
      { length: 400 },
      (_, index) =>
        `src/app/(main)/sessions/[id]/_components/long-component-name-${String(index).padStart(3, '0')}.tsx`,
    );
    expect(decide(paths.map((path) => modified(path)))).toEqual({
      scope: 'full',
      reason: 'TOO_MANY_INPUTS',
      paths: paths.slice(0, 20),
    });
  });
});

describe('e2eToolsArguments', () => {
  it('全件では固定コマンドの引数を返す', () => {
    expect(e2eToolsArguments(FULL_SCOPE, 'result.json', FULL_ARGS)).toEqual([
      'run',
      '--config',
      'scripts/e2e/vitest.config.ts',
    ]);
  });

  it('related では固定の前置きにソース、版管理外の実入力、宣言テストを順に足す', () => {
    expect(
      e2eToolsArguments(
        RELATED_SCOPE,
        'C:/test results/results.json',
        FULL_ARGS,
      ),
    ).toEqual([
      'related',
      '--run',
      '--config',
      'scripts/e2e/vitest.config.ts',
      '--reporter=default',
      '--reporter=json',
      '--outputFile.json=C:/test results/results.json',
      'src/a.ts',
      RUNTIME_INPUT,
      ...DECLARED_TESTS,
    ]);
  });

  it.each([
    '-x',
    '../src/a.ts',
    'src/../docs/a.ts',
    'docs/a.md',
  ])('範囲外のソースパス %s を拒む', (path) => {
    expect(() =>
      e2eToolsArguments(
        { ...RELATED_SCOPE, sources: [path] },
        'result.json',
        FULL_ARGS,
      ),
    ).toThrow();
  });

  it.each([
    '-x',
    'src/a.ts',
    'scripts/e2e/a.test.ts',
    'styled-system/../a.ts',
    'e2e/a.ts',
    'docs/a.md',
  ])('不正な版管理外の実入力パス %s を拒む', (path) => {
    expect(() =>
      e2eToolsArguments(
        { ...RELATED_SCOPE, runtimeInputs: [path] },
        'result.json',
        FULL_ARGS,
      ),
    ).toThrow();
  });

  it.each([
    '-x',
    '../scripts/e2e/example.test.ts',
    'scripts/e2e/../../src/example.test.ts',
    'scripts/e2e/example.ts',
  ])('範囲外の宣言テストのパス %s を拒む', (path) => {
    expect(() =>
      e2eToolsArguments(
        { ...RELATED_SCOPE, declaredTests: [path] },
        'result.json',
        FULL_ARGS,
      ),
    ).toThrow();
  });
});

describe('verifyRelatedResults', () => {
  const reportsRoot = 'C:/Development/scenario-manager';
  const extraTest = 'scripts/e2e/extractors/zodConstruction.test.ts';
  let directory: string;
  let resultFile: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'e2e-tools-results-'));
    resultFile = join(directory, 'e2e-tools-results.json');
  });

  afterEach(async () => {
    await rm(resultFile, { force: true });
    await rmdir(directory);
  });

  const writeReport = (names: string[], numTotalTests = names.length) =>
    writeFile(
      resultFile,
      JSON.stringify({
        testResults: names.map((name) => ({ name })),
        numTotalTests,
      }),
    );

  it.each([
    { root: reportsRoot, separator: '/' },
    { root: reportsRoot, separator: '\\' },
    { root: reportsRoot.replaceAll('/', '\\'), separator: '/' },
    { root: '/development/scenario-manager', separator: '/' },
  ])('絶対パスを POSIX 形式の相対パスに直す ($root、$separator)', async ({
    root,
    separator,
  }) => {
    const files = [extraTest, ...DECLARED_TESTS].map((test) =>
      `${root.replaceAll('\\', '/')}/${test}`.replaceAll('/', separator),
    );
    await writeReport(files);
    await expect(
      verifyRelatedResults(root, resultFile, RELATED_SCOPE),
    ).resolves.toEqual([...DECLARED_TESTS, extraTest]);
  });

  it('レポートのファイル一覧が空なら失敗する', async () => {
    await writeReport([], 1);
    await expect(
      verifyRelatedResults(reportsRoot, resultFile, RELATED_SCOPE),
    ).rejects.toThrow('実行されたテストがありません');
  });

  it('ファイル一覧があってもテスト件数が0なら失敗する', async () => {
    await writeReport(
      DECLARED_TESTS.map((file) => `${reportsRoot}/${file}`),
      0,
    );
    await expect(
      verifyRelatedResults(reportsRoot, resultFile, RELATED_SCOPE),
    ).rejects.toThrow('実行されたテストがありません');
  });

  it('宣言テストが一部でも欠けていれば失敗する', async () => {
    await writeReport([`${reportsRoot}/scripts/e2e/criteriaLinks.test.ts`]);
    await expect(
      verifyRelatedResults(reportsRoot, resultFile, RELATED_SCOPE),
    ).rejects.toThrow('scripts/e2e/extractors/surfaces.test.ts');
  });

  it.each([
    `${reportsRoot}/src/example.test.ts`,
    `${reportsRoot}/scripts/e2e/fixtures/example.test.ts`,
    `${reportsRoot}/scripts/e2e/example.ts`,
    `${reportsRoot}-other/scripts/e2e/example.test.ts`,
  ])('範囲外のテストが含まれていれば失敗する (%s)', async (outside) => {
    await writeReport([
      ...DECLARED_TESTS.map((file) => `${reportsRoot}/${file}`),
      outside,
    ]);
    await expect(
      verifyRelatedResults(reportsRoot, resultFile, RELATED_SCOPE),
    ).rejects.toThrow('対象外のファイル');
  });

  it.each([
    '{',
    '{"testResults":[{"name":42}],"numTotalTests":1}',
  ])('壊れた JSON やスキーマ違反を拒む (%s)', async (report) => {
    await writeFile(resultFile, report);
    await expect(
      verifyRelatedResults(reportsRoot, resultFile, RELATED_SCOPE),
    ).rejects.toThrow();
  });
});
