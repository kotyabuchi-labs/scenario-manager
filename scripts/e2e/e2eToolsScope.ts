import { isNil } from 'ramda';
import { z } from 'zod';

import { assertInputPath } from './fingerprintPaths';

import { readFile } from 'node:fs/promises';
import { posix, win32 } from 'node:path';

import type { GitSnapshot } from './gitSnapshotSchema';

// related に渡すパスの合計文字数（区切りを含む）。Windows のコマンドラインの上限（約32K文字）から、
// node・vitest の実行パスと固定の引数・結果ファイルのパスの分を残す。styled-system の生成物は約160件で約5K文字。
const MAX_ARGUMENT_CHARACTERS = 24_000;
// 今の版管理外の実入力は PandaCSS の生成物だけ。ほかの場所の版管理外のファイルは、どのテストが読むか決められないので全件にする。
const RUNTIME_INPUT_PREFIX = 'styled-system/';
const MAX_REASON_PATHS = 20;
const WINDOWS_ABSOLUTE_ROOT = /^(?:[a-z]:\/|\/\/)/iu;
const RELATED_RESULTS_SCHEMA = z.object({
  testResults: z.array(z.object({ name: z.string() })),
  numTotalTests: z.number(),
});

type E2eToolsFullReason =
  | 'FORCED'
  | 'CI'
  | 'SNAPSHOT_REASON'
  | 'UNVERSIONED_OUTSIDE_SCOPE'
  | 'EMPTY_DIFF'
  | 'OUTSIDE_SCOPE'
  | 'SOURCE_REMOVED'
  | 'TOO_MANY_INPUTS';

type E2eToolsScope =
  | { scope: 'full'; reason: E2eToolsFullReason; paths: string[] }
  | {
      scope: 'related';
      sources: string[];
      runtimeInputs: string[];
      declaredTests: string[];
    };

type E2eToolsScopeInput = {
  changedPaths: Readonly<GitSnapshot['changedPaths']>;
  reasons: Readonly<GitSnapshot['reasons']>;
  forceFull: boolean;
  mode: GitSnapshot['mode'];
  declaredTests: readonly string[];
};

const sortedUnique = (paths: readonly string[]) => [...new Set(paths)].sort();

const full = (
  reason: E2eToolsFullReason,
  paths: readonly string[] = [],
): Extract<E2eToolsScope, { scope: 'full' }> => ({
  scope: 'full',
  reason,
  paths: sortedUnique(paths).slice(0, MAX_REASON_PATHS),
});

const isSourcePath = (path: string) => path.startsWith('src/');

const isRuntimeInputPath = (path: string) =>
  path.startsWith(RUNTIME_INPUT_PREFIX);

// scripts/e2e/vitest.config.ts の include・exclude と同じ範囲。食い違いは e2eToolsScope.test.ts で止める。
const E2E_TOOLS_TEST_DIRECTORY = 'scripts/e2e/';
const E2E_TOOLS_EXCLUDED_DIRECTORY = 'scripts/e2e/fixtures/';
const E2E_TOOLS_TEST_SUFFIX = '.test.ts';

/** e2e-tools（scripts/e2e/vitest.config.ts）が流すテストファイルのパスか。 */
export const isE2eToolsTestPath = (path: string) =>
  path.startsWith(E2E_TOOLS_TEST_DIRECTORY) &&
  !path.startsWith(E2E_TOOLS_EXCLUDED_DIRECTORY) &&
  path.endsWith(E2E_TOOLS_TEST_SUFFIX);

export const E2E_TOOLS_TEST_RANGE = {
  include: `${E2E_TOOLS_TEST_DIRECTORY}**/*${E2E_TOOLS_TEST_SUFFIX}`,
  exclude: `${E2E_TOOLS_EXCLUDED_DIRECTORY}**`,
} as const;

/** 固定した snapshot から e2e-tools を全件流すか絞るかを決める。 */
export const decideE2eToolsScope = ({
  changedPaths,
  reasons,
  forceFull,
  mode,
  declaredTests,
}: E2eToolsScopeInput): E2eToolsScope => {
  if (forceFull) return full('FORCED');
  if (mode === 'ci') return full('CI');
  const dependencyReasons = reasons.filter(
    ({ code }) => code === 'DEPENDENCY_INPUT_CHANGED',
  );
  if (dependencyReasons.length > 0)
    return full(
      'SNAPSHOT_REASON',
      dependencyReasons.flatMap(({ paths }) => paths),
    );
  const runtimeInputs = sortedUnique(
    reasons
      .filter(({ code }) => code === 'UNVERSIONED_RUNTIME_INPUT')
      .flatMap(({ paths }) => paths),
  );
  const unversionedOutside = runtimeInputs.filter(
    (path) => !isRuntimeInputPath(path),
  );
  if (unversionedOutside.length > 0)
    return full('UNVERSIONED_OUTSIDE_SCOPE', unversionedOutside);
  if (changedPaths.length === 0) return full('EMPTY_DIFF');

  const outside = changedPaths
    .flatMap(({ oldPath, newPath }) => [oldPath, newPath])
    .filter((path): path is string => !isNil(path))
    .filter((path) => !isSourcePath(path) && !path.startsWith('docs/'));
  if (outside.length > 0) return full('OUTSIDE_SCOPE', outside);

  const removed = changedPaths.flatMap((change) =>
    (change.status === 'D' || change.status === 'R') &&
    isSourcePath(change.oldPath)
      ? [change.oldPath]
      : [],
  );
  if (removed.length > 0) return full('SOURCE_REMOVED', removed);

  const sources = sortedUnique(
    changedPaths.flatMap(({ newPath }) =>
      !isNil(newPath) && isSourcePath(newPath) ? [newPath] : [],
    ),
  );
  const argumentPaths = [...sources, ...runtimeInputs, ...declaredTests];
  const argumentCharacters = argumentPaths.reduce(
    (total, path) => total + path.length + 1,
    0,
  );
  if (argumentCharacters > MAX_ARGUMENT_CHARACTERS)
    return full('TOO_MANY_INPUTS', [...sources, ...runtimeInputs]);
  return {
    scope: 'related',
    sources,
    runtimeInputs,
    declaredTests: [...declaredTests],
  };
};

/**
 * 全件の固定の引数（`run --config ...`）を受け取り、related に渡すパスを検証して引数を組み立てる。
 * 固定の引数は qualityChecks.ts の CHECKS が正本で、呼び出し側が渡す。
 */
export const e2eToolsArguments = (
  scope: E2eToolsScope,
  resultFile: string,
  fullArgs: readonly string[],
) => {
  const [command, ...configArgs] = fullArgs;
  if (command !== 'run')
    throw new Error('test:e2e-tools の固定コマンドが run ではありません。');
  if (scope.scope === 'full') return [...fullArgs];

  for (const path of scope.sources) {
    assertInputPath(path);
    if (!isSourcePath(path))
      throw new Error(`related のソースパスが不正です: ${path}`);
  }
  for (const path of scope.runtimeInputs) {
    assertInputPath(path);
    if (!isRuntimeInputPath(path))
      throw new Error(`related の版管理外の実入力パスが不正です: ${path}`);
  }
  for (const path of scope.declaredTests) {
    assertInputPath(path);
    if (!isE2eToolsTestPath(path))
      throw new Error(`related の宣言テストのパスが不正です: ${path}`);
  }

  return [
    'related',
    '--run',
    ...configArgs,
    '--reporter=default',
    '--reporter=json',
    `--outputFile.json=${resultFile}`,
    ...scope.sources,
    ...scope.runtimeInputs,
    ...scope.declaredTests,
  ];
};

/** JSON レポートを照合し、実行したテストをリポジトリ相対のパス順で返す。 */
export const verifyRelatedResults = async (
  root: string,
  resultFile: string,
  scope: Extract<E2eToolsScope, { scope: 'related' }>,
) => {
  const report = RELATED_RESULTS_SCHEMA.parse(
    JSON.parse(await readFile(resultFile, 'utf8')),
  );
  if (report.testResults.length === 0 || report.numTotalTests <= 0)
    throw new Error('related で実行されたテストがありません。');

  const rootPath = root.replaceAll('\\', '/');
  const paths = WINDOWS_ABSOLUTE_ROOT.test(rootPath) ? win32 : posix;
  const executed = new Set<string>();
  for (const { name } of report.testResults) {
    const absolute = paths.resolve(rootPath, name.replaceAll('\\', '/'));
    const file = paths.relative(rootPath, absolute).replaceAll('\\', '/');
    if (!isE2eToolsTestPath(file))
      throw new Error(
        `related の実行結果に対象外のファイルがあります: ${file}`,
      );
    assertInputPath(file);
    executed.add(file);
  }
  const missing = scope.declaredTests.filter((file) => !executed.has(file));
  if (missing.length > 0)
    throw new Error(
      `related で実行されなかった宣言テスト: ${missing.join(', ')}`,
    );
  return [...executed].sort();
};

export type { E2eToolsFullReason, E2eToolsScope };
