import { isNil } from 'ramda';

import { comparePaths } from './fingerprintPaths';

import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { Dirent } from 'node:fs';

/** 鍵の形式を変えたら上げる。古い記録は使い回さない。 */
export const BUILD_KEY_SCHEMA_VERSION = 1;

export const BUILD_TARGETS = ['next', 'storybook'] as const;
type BuildTarget = (typeof BUILD_TARGETS)[number];
/** 鍵の計算と判断が読む環境変数。process.env もそのまま渡せる。 */
type BuildEnvironment = Readonly<Record<string, string | undefined>>;

// アプリのビルドが読む入力。spec・品質ゲートのscripts・文書は含めない。
const SHARED_DIRECTORIES = ['src', 'public', 'styled-system', 'patches'];
const SHARED_FILES = [
  'package.json',
  'pnpm-lock.yaml',
  'tsconfig.json',
  'panda.config.ts',
  'postcss.config.cjs',
  'next.config.ts',
  // lockfileの宣言ではなく、実際に入っている依存の状態。
  'node_modules/.pnpm/lock.yaml',
];
const STORYBOOK_DIRECTORY = '.storybook';
// Storybookのテストとその設定・結果はビルドの入力ではない。
const STORYBOOK_EXCLUDED = new Set([
  '.storybook/tests',
  '.storybook/test-results',
  '.storybook/playwright.config.ts',
]);
// .storybook/main.ts が検証モードのために import するファイル。
const STORYBOOK_FILES = [
  'scripts/e2e/storybookVerificationWorkspace.ts',
  'scripts/e2e/verificationContext.ts',
];
// Nextがビルド時に読むdotenv。値はhashにだけ使い、記録しない。
const ENV_FILES = [
  '.env',
  '.env.local',
  '.env.production',
  '.env.production.local',
];
const ENV_PREFIX = /^(?:NEXT_PUBLIC_|STORYBOOK_)/;
const ENV_KEYS = new Set(['SCENARIO_E2E_BUILD', 'NODE_ENV']);
const SKIPPED_NAMES = new Set(['node_modules', '.git']);

const sha256 = (value: Buffer | string) =>
  createHash('sha256').update(value).digest('hex');

type FileHash = { path: string; sha256: string };

const readIfFile = async (root: string, path: string) => {
  try {
    const stat = await lstat(join(root, path));
    if (stat.isSymbolicLink())
      throw new Error(`ビルド入力のsymlinkは許可されません: ${path}`);
    return stat.isFile() ? await readFile(join(root, path)) : undefined;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return undefined;
    throw error;
  }
};

const hashDirectory = async (
  root: string,
  directory: string,
  excluded: ReadonlySet<string>,
  files: FileHash[],
) => {
  let entries: Dirent[];
  try {
    entries = await readdir(join(root, directory), { withFileTypes: true });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return;
    throw error;
  }
  for (const entry of entries) {
    const path = `${directory}/${entry.name}`;
    if (SKIPPED_NAMES.has(entry.name) || excluded.has(path)) continue;
    if (entry.isSymbolicLink())
      throw new Error(`ビルド入力のsymlinkは許可されません: ${path}`);
    if (entry.isDirectory()) {
      await hashDirectory(root, path, excluded, files);
    } else if (entry.isFile()) {
      files.push({ path, sha256: sha256(await readFile(join(root, path))) });
    }
  }
};

const hashEnvironment = async (root: string, env: BuildEnvironment) => {
  const files: FileHash[] = [];
  for (const path of ENV_FILES) {
    const contents = await readIfFile(root, path);
    if (!isNil(contents)) files.push({ path, sha256: sha256(contents) });
  }
  const variables = Object.entries(env)
    .filter(([key]) => ENV_PREFIX.test(key) || ENV_KEYS.has(key))
    .sort(([left], [right]) => comparePaths(left, right));
  return sha256(JSON.stringify({ files, variables }));
};

/**
 * ビルド結果を決める入力のdigestを返す。
 * 環境変数とdotenvの値はdigestにだけ混ぜ、戻り値から復元できない形にする。
 */
export const computeBuildKey = async (
  root: string,
  target: BuildTarget,
  env: BuildEnvironment,
) => {
  const files: FileHash[] = [];
  const directories =
    target === 'storybook'
      ? [...SHARED_DIRECTORIES, STORYBOOK_DIRECTORY]
      : SHARED_DIRECTORIES;
  for (const directory of directories)
    await hashDirectory(root, directory, STORYBOOK_EXCLUDED, files);
  const singles =
    target === 'storybook'
      ? [...SHARED_FILES, ...STORYBOOK_FILES]
      : SHARED_FILES;
  for (const path of singles) {
    const contents = await readIfFile(root, path);
    if (!isNil(contents)) files.push({ path, sha256: sha256(contents) });
  }
  files.sort((left, right) => comparePaths(left.path, right.path));
  return sha256(
    JSON.stringify({
      schemaVersion: BUILD_KEY_SCHEMA_VERSION,
      target,
      node: process.version,
      platform: process.platform,
      files,
      environment: await hashEnvironment(root, env),
    }),
  );
};

export type { BuildEnvironment, BuildTarget };
