import { isNil } from 'ramda';
import { z } from 'zod';

import { assertInputPath } from './fingerprintPaths';
import { CHECKS } from './qualityChecks';

import { readFile } from 'node:fs/promises';
import { posix, win32 } from 'node:path';

import type { GitSnapshot } from './gitSnapshotSchema';

const MAX_SOURCES = 200;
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
  | 'EMPTY_DIFF'
  | 'OUTSIDE_SCOPE'
  | 'SOURCE_REMOVED'
  | 'TOO_MANY_SOURCES';

type E2eToolsScope =
  | { scope: 'full'; reason: E2eToolsFullReason; paths: string[] }
  | { scope: 'related'; sources: string[]; declaredTests: string[] };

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

const isE2eToolsTestPath = (path: string) =>
  path.startsWith('scripts/e2e/') &&
  !path.startsWith('scripts/e2e/fixtures/') &&
  path.endsWith('.test.ts');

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
  if (reasons.length > 0)
    return full(
      'SNAPSHOT_REASON',
      reasons.flatMap(({ paths }) => paths),
    );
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
  if (sources.length > MAX_SOURCES) return full('TOO_MANY_SOURCES', sources);
  return { scope: 'related', sources, declaredTests: [...declaredTests] };
};

/** 固定の Vitest 設定を使い、related に渡すパスを検証する。 */
export const e2eToolsArguments = (scope: E2eToolsScope, resultFile: string) => {
  const check = CHECKS.find(([name]) => name === 'test:e2e-tools');
  if (isNil(check))
    throw new Error('test:e2e-tools の固定コマンドがありません。');
  const [, , args] = check;
  if (scope.scope === 'full') return [...args];

  for (const path of scope.sources) {
    assertInputPath(path);
    if (!isSourcePath(path))
      throw new Error(`related のソースパスが不正です: ${path}`);
  }
  for (const path of scope.declaredTests) {
    assertInputPath(path);
    if (!isE2eToolsTestPath(path))
      throw new Error(`related の宣言テストのパスが不正です: ${path}`);
  }

  const [, ...configArgs] = args;
  return [
    'related',
    '--run',
    ...configArgs,
    '--reporter=default',
    '--reporter=json',
    `--outputFile.json=${resultFile}`,
    ...scope.sources,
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
