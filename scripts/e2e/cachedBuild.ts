import { isNil } from 'ramda';
import { z } from 'zod';

import {
  BUILD_KEY_SCHEMA_VERSION,
  BUILD_TARGETS,
  computeBuildKey,
} from './cachedBuildKey';
import {
  STORYBOOK_TEST_OUTPUT,
  writeStorybookTestServerMarker,
} from './storybookTestServer';
import { resolveStorybookVerificationCli } from './storybookVerificationCli';

import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { BuildEnvironment, BuildTarget } from './cachedBuildKey';

const NEXT_OUTPUT = '.next-e2e';

/** 成果物と、使い回しの記録の置き場所。Storybookの記録はpreviewで配信されないよう出力の外に置く。 */
const TARGETS = {
  next: {
    keyFile: `${NEXT_OUTPUT}/e2e-build-key.json`,
    artifact: `${NEXT_OUTPUT}/BUILD_ID`,
  },
  storybook: {
    keyFile: `${STORYBOOK_TEST_OUTPUT}.build-key.json`,
    artifact: `${STORYBOOK_TEST_OUTPUT}/index.json`,
  },
} as const satisfies Record<BuildTarget, { keyFile: string; artifact: string }>;

const buildKeySchema = z.strictObject({
  schemaVersion: z.literal(BUILD_KEY_SCHEMA_VERSION),
  target: z.enum(BUILD_TARGETS),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  buildId: z.string().min(1).optional(),
});

type Build = (target: BuildTarget) => Promise<number>;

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

const readBuildId = async (root: string, target: BuildTarget) =>
  target === 'next'
    ? (await readText(join(root, TARGETS.next.artifact)))?.trim()
    : undefined;

const isTruthy = (value: string | undefined) =>
  !isNil(value) && value !== '' && value !== '0' && value !== 'false';

const canReuse = async (root: string, target: BuildTarget, digest: string) => {
  const { keyFile, artifact } = TARGETS[target];
  const text = await readText(join(root, keyFile));
  if (isNil(text) || !(await isFile(join(root, artifact)))) return false;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return false;
  }
  const record = buildKeySchema.safeParse(json);
  return (
    record.success &&
    record.data.target === target &&
    record.data.digest === digest &&
    record.data.buildId === (await readBuildId(root, target))
  );
};

type RunOptions = {
  root: string;
  target: BuildTarget;
  env: BuildEnvironment;
  build: Build;
  write?: (text: string) => void;
};

/**
 * 入力が前回の成功したビルドと同じならビルドを省き、違えば作り直す。
 * 記録はビルドの前後で入力が変わらなかった成功時にだけ残す。
 * storybook は成功したら、テスト用サーバーが自分の worktree のものだと分かる印を出力に書く。
 */
export const runCachedBuild = async (options: RunOptions) => {
  const exitCode = await buildOrReuse(options);
  if (exitCode === 0 && options.target === 'storybook')
    await writeStorybookTestServerMarker(options.root);
  return exitCode;
};

const buildOrReuse = async ({
  root,
  target,
  env,
  build,
  // Playwright は webServer の stdout を捨て stderr だけを表示するので、知らせは stderr に出す。
  write = (text) => process.stderr.write(text),
}: RunOptions) => {
  // 出力先は next.config.ts がこの2つの変数で決める。.next（dev）や隔離実行の出力に混ぜない。
  if (
    target === 'next' &&
    (env.SCENARIO_E2E_BUILD !== '1' || !isNil(env.SCENARIO_E2E_RUN_ID))
  )
    throw new Error(
      'nextのビルドはSCENARIO_E2E_BUILD=1で、隔離実行の外でだけ使い回せます。',
    );
  const keyFile = join(root, TARGETS[target].keyFile);
  const isForced = isTruthy(env.CI) || env.E2E_FORCE_BUILD === '1';
  const before = await computeBuildKey(root, target, env);
  if (!isForced && (await canReuse(root, target, before))) {
    write(`ビルドを使い回します（${target}）\n`);
    return 0;
  }
  // 途中で止まったビルドを使い回さないよう、ビルドの前に記録を消す。
  await rm(keyFile, { force: true });
  const exitCode = await build(target);
  if (exitCode !== 0) return exitCode;
  const after = await computeBuildKey(root, target, env);
  if (after !== before) {
    write('ビルド中に入力が変わったため、使い回しの記録を残しません\n');
    return 0;
  }
  const buildId = await readBuildId(root, target);
  await mkdir(dirname(keyFile), { recursive: true });
  await writeFile(
    keyFile,
    `${JSON.stringify(
      buildKeySchema.parse({
        schemaVersion: BUILD_KEY_SCHEMA_VERSION,
        target,
        digest: after,
        ...(isNil(buildId) ? {} : { buildId }),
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
  (target) => {
    const [cli, args] =
      target === 'next'
        ? [
            createRequire(join(root, 'package.json')).resolve(
              'next/dist/bin/next',
            ),
            ['build'],
          ]
        : [
            resolveStorybookVerificationCli(root, 'storybook'),
            [
              'build',
              '--output-dir',
              STORYBOOK_TEST_OUTPUT,
              '--disable-telemetry',
            ],
          ];
    return new Promise((resolveExit, reject) => {
      const child = spawn(process.execPath, [cli, ...args], {
        cwd: root,
        env,
        stdio: 'inherit',
      });
      child.once('error', reject);
      child.once('close', (code) => resolveExit(code ?? 1));
    });
  };

const entry = process.argv[1];
if (!isNil(entry) && resolve(entry) === fileURLToPath(import.meta.url)) {
  try {
    const target = z.enum(BUILD_TARGETS).parse(process.argv[2]);
    const root = process.cwd();
    process.exitCode = await runCachedBuild({
      root,
      target,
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
