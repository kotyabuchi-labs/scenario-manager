import { isNil } from 'ramda';
import { z } from 'zod';

import { BUILD_KEY_SCHEMA_VERSION, computeBuildKey } from './cachedBuildKey';
import {
  STORYBOOK_TEST_OUTPUT,
  writeStorybookTestServerMarker,
} from './storybookTestServer';
import { resolveStorybookVerificationCli } from './storybookVerificationCli';

import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { BuildEnvironment } from './cachedBuildKey';

/** 使い回しの記録。previewで配信されないよう出力の外に置く。 */
const KEY_FILE = `${STORYBOOK_TEST_OUTPUT}.build-key.json`;
const ARTIFACT = `${STORYBOOK_TEST_OUTPUT}/index.json`;

const buildKeySchema = z.strictObject({
  schemaVersion: z.literal(BUILD_KEY_SCHEMA_VERSION),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
});

type Build = () => Promise<number>;

const readText = async (path: string) => {
  try {
    return await readFile(path, 'utf8');
  } catch {
    return undefined;
  }
};

const isFile = async (path: string) => {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
};

const isTruthy = (value: string | undefined) =>
  !isNil(value) && value !== '' && value !== '0' && value !== 'false';

const canReuse = async (root: string, digest: string) => {
  const text = await readText(join(root, KEY_FILE));
  if (isNil(text) || !(await isFile(join(root, ARTIFACT)))) return false;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return false;
  }
  const record = buildKeySchema.safeParse(json);
  return record.success && record.data.digest === digest;
};

type RunOptions = {
  root: string;
  env: BuildEnvironment;
  build: Build;
  write?: (text: string) => void;
};

/**
 * Storybookの入力が前回の成功したビルドと同じならビルドを省き、違えば作り直す。
 * 記録はビルドの前後で入力が変わらなかった成功時にだけ残す。
 * 成功したら、テスト用サーバーが自分の worktree のものだと分かる印を出力に書く。
 */
export const runCachedBuild = async (options: RunOptions) => {
  const exitCode = await buildOrReuse(options);
  if (exitCode === 0) await writeStorybookTestServerMarker(options.root);
  return exitCode;
};

const buildOrReuse = async ({
  root,
  env,
  build,
  // Playwright は webServer の stdout を捨て stderr だけを表示するので、知らせは stderr に出す。
  write = (text) => process.stderr.write(text),
}: RunOptions) => {
  const keyFile = join(root, KEY_FILE);
  const isForced = isTruthy(env.CI) || env.E2E_FORCE_BUILD === '1';
  const before = await computeBuildKey(root, env);
  if (!isForced && (await canReuse(root, before))) {
    write('Storybookのビルドを使い回します\n');
    return 0;
  }
  // 途中で止まったビルドを使い回さないよう、ビルドの前に記録を消す。
  await rm(keyFile, { force: true });
  const exitCode = await build();
  if (exitCode !== 0) return exitCode;
  const after = await computeBuildKey(root, env);
  if (after !== before) {
    write('ビルド中に入力が変わったため、使い回しの記録を残しません\n');
    return 0;
  }
  await mkdir(dirname(keyFile), { recursive: true });
  await writeFile(
    keyFile,
    `${JSON.stringify(
      buildKeySchema.parse({
        schemaVersion: BUILD_KEY_SCHEMA_VERSION,
        digest: after,
      }),
      null,
      2,
    )}\n`,
  );
  return 0;
};

/** シェルを通さず、インストール済みのCLIをnodeで起動する。 */
const spawnBuild =
  (root: string, env: NodeJS.ProcessEnv): Build =>
  () =>
    new Promise((resolveExit, reject) => {
      const child = spawn(
        process.execPath,
        [
          resolveStorybookVerificationCli(root, 'storybook'),
          'build',
          '--output-dir',
          STORYBOOK_TEST_OUTPUT,
          '--disable-telemetry',
        ],
        { cwd: root, env, stdio: 'inherit' },
      );
      child.once('error', reject);
      child.once('close', (code) => resolveExit(code ?? 1));
    });

const entry = process.argv[1];
if (!isNil(entry) && resolve(entry) === fileURLToPath(import.meta.url)) {
  try {
    const root = process.cwd();
    process.exitCode = await runCachedBuild({
      root,
      env: process.env,
      build: spawnBuild(root, process.env),
    });
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : 'ビルドに失敗しました。'}\n`,
    );
    process.exitCode = 1;
  }
}
