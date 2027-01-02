import { isNil } from 'ramda';
import { z } from 'zod';

import { toBuildFolder } from '../../src/spa/screenPath';
import { runLocalCommand } from './environmentCommands';
import { assertFixtureConnection } from './environmentCredentials';
import { readArtifact } from './ledgerArtifacts';

import { createHash, randomBytes } from 'node:crypto';
import {
  lstat,
  mkdir,
  readFile,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';

import type { FixtureConnection } from './environmentCredentials';

const NEXT_VERSION = '16.5.1';
const BUILD_TIMEOUT_MS = 20 * 60_000;
const REMOVE_OPTIONS = {
  recursive: true,
  force: true,
  // Windowsで一時的に開かれている場合は、待ち時間を100msずつ増やして最大7回再試行する。
  maxRetries: 7,
  retryDelay: 100,
};
const OS_KEYS = new Set([
  'PATH',
  'PATHEXT',
  'SYSTEMROOT',
  'WINDIR',
  'COMSPEC',
  'TEMP',
  'TMP',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'HOME',
]);
const hash = (value: string) =>
  createHash('sha256').update(value).digest('hex');

type BuildOptions = {
  signal: AbortSignal;
  log: string;
  onBuild?: () => void;
};

/** build/server/testへはOS起動条件と明示したlocal公開設定だけを渡す。 */
export const isolatedAppEnvironment = (
  connection: FixtureConnection,
  buildId: string,
  source: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv => {
  assertFixtureConnection(connection);
  const env = { ...source };
  for (const key of Object.keys(env))
    if (!OS_KEYS.has(key.toUpperCase())) Reflect.deleteProperty(env, key);
  return Object.assign(env, {
    NODE_ENV: 'production',
    CI: '1',
    NO_COLOR: '1',
    NEXT_TELEMETRY_DISABLED: '1',
    SCENARIO_E2E_BUILD: '1',
    SCENARIO_E2E_BUILD_ID: buildId,
    SCENARIO_E2E_RUN_ID: connection.manifest.runId,
    // Next 16.5.1のloadEnvConfig/processEnv境界。版固定と実@next/env回帰で保証する。
    __NEXT_PROCESSED_ENV: 'true',
    NEXT_PUBLIC_SUPABASE_URL: connection.manifest.apiUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: connection.anonKey,
  });
};

/** 保存先までのパスが物理ディレクトリを指すことを確認する。 */
export const assertPlainAppDirectory = async (path: string) => {
  const stat = await lstat(path);
  if (
    !stat.isDirectory() ||
    stat.isSymbolicLink() ||
    (await realpath(path)) !== path
  )
    throw new Error('appの保存先は物理directoryに限定してください。');
};

/**
 * 1 回の検証内で Next の本番ビルドとその成果物を所有する。
 * ビルドは検証中だけ再利用し、cachedBuild.ts のように検証をまたいでキャッシュしない。
 */
export const createVerificationAppBuild = (worktreeRoot: string) => {
  const buildId = randomBytes(6).toString('hex');
  const buildName = `build-${buildId}`;
  const distRoot = join(worktreeRoot, '.next-e2e');
  const distDirectory = join(distRoot, buildName);
  const buildsRoot = join(
    worktreeRoot,
    'test-results',
    'environments',
    'builds',
  );
  const configDirectory = join(buildsRoot, buildId);
  const screensDirectory = join(worktreeRoot, 'public', toBuildFolder(buildId));
  const tsconfigPath = join(configDirectory, 'tsconfig.json');
  const ownedDirectories = new Set<string>();
  let nextEnvChanged: boolean | null = null;
  let disposal: Promise<void> | undefined;

  const performBuild = async (
    connection: FixtureConnection,
    options: BuildOptions,
  ) => {
    options.signal.throwIfAborted();
    const env = isolatedAppEnvironment(connection, buildId);
    await assertPlainAppDirectory(worktreeRoot);
    const require = createRequire(join(worktreeRoot, 'package.json'));
    z.object({ version: z.literal(NEXT_VERSION) }).parse(
      JSON.parse(await readFile(require.resolve('next/package.json'), 'utf8')),
    );
    const nextCLI = require.resolve('next/dist/bin/next');
    const viteCLI = join(
      dirname(require.resolve('vite/package.json')),
      'bin/vite.js',
    );

    await mkdir(distRoot, { recursive: true });
    await assertPlainAppDirectory(distRoot);
    await mkdir(distDirectory);
    ownedDirectories.add(distDirectory);
    await mkdir(buildsRoot, { recursive: true });
    await assertPlainAppDirectory(buildsRoot);
    await mkdir(configDirectory, { mode: 0o700 });
    ownedDirectories.add(configDirectory);
    await assertPlainAppDirectory(configDirectory);
    // WindowsのTurbopackでも解決できるよう、ビルド用tsconfigからの相対パスで統一する。
    const configRoot = relative(configDirectory, worktreeRoot).replaceAll(
      '\\',
      '/',
    );
    await writeFile(
      tsconfigPath,
      JSON.stringify(
        {
          extends: `${configRoot}/tsconfig.json`,
          include: [
            'next-env.d.ts',
            'src/**/*.ts',
            'src/**/*.tsx',
            'next.config.ts',
            `.next-e2e/${buildName}/types/**/*.ts`,
          ].map((file) => `${configRoot}/${file}`),
          exclude: [
            'node_modules',
            'test-results',
            'styled-system/**/*.d.ts',
            'styled-system/**/*.js',
            'styled-system/**/*.mjs',
          ].map((file) => `${configRoot}/${file}`),
        },
        null,
        2,
      ),
      { flag: 'wx', mode: 0o600 },
    );

    const nextEnvBefore = readArtifact(worktreeRoot, 'next-env.d.ts');
    options.onBuild?.();
    const controller = new AbortController();
    const signal = AbortSignal.any([options.signal, controller.signal]);
    const deadline = setTimeout(() => controller.abort(), BUILD_TIMEOUT_MS);
    const failures: unknown[] = [];
    try {
      signal.throwIfAborted();
      // Next.js から移した画面。next start は起動したときの public を配るので、先に作る
      ownedDirectories.add(screensDirectory);
      for (const { args, log } of [
        {
          args: [viteCLI, 'build', '--config', 'src/spa/vite.config.ts'],
          // ログは上書きできないので、ビルドごとに分ける
          log: join(dirname(options.log), 'screens-build.private.log'),
        },
        { args: [nextCLI, 'build'], log: options.log },
      ]) {
        await runLocalCommand('node', args, {
          cwd: worktreeRoot,
          env,
          signal,
          log,
        });
        signal.throwIfAborted();
      }
    } catch (error) {
      failures.push(error);
    } finally {
      clearTimeout(deadline);
    }
    try {
      nextEnvChanged =
        readArtifact(worktreeRoot, 'next-env.d.ts') !== nextEnvBefore;
    } catch (error) {
      failures.push(error);
    }
    if (failures.length > 0)
      throw failures.length === 1 ? failures[0] : new AggregateError(failures);
    return { nextCLI, nextEnvChanged };
  };

  let attempt:
    | { key: string; result: ReturnType<typeof performBuild> }
    | undefined;
  let notifySettled: () => void = () => undefined;
  const settled = new Promise<void>((resolve) => {
    notifySettled = resolve;
  });
  return {
    buildId,
    distDirectory,
    tsconfigPath,
    // ビルドが失敗しても、実行中に変わったnext-env.d.tsを記録できる。
    get nextEnvChanged() {
      return nextEnvChanged;
    },
    build(connection: FixtureConnection, options: BuildOptions) {
      if (!isNil(disposal))
        return Promise.reject(new Error('appビルドの所有者は破棄済みです。'));
      if (connection.manifest.worktreeRoot !== worktreeRoot)
        return Promise.reject(new Error('appビルドのworktreeが一致しません。'));
      const key = `${hash(connection.manifest.apiUrl)}:${hash(connection.anonKey)}`;
      if (!isNil(attempt)) {
        if (attempt.key !== key)
          return Promise.reject(
            new Error('appビルドの公開設定が一致しません。'),
          );
        return attempt.result;
      }
      const result = performBuild(connection, options);
      attempt = { key, result };
      void result.then(notifySettled, notifySettled);
      return result;
    },
    /** 最初のビルドが成功・失敗のどちらかで終わると解決する（並行させるstageの開始合図）。 */
    settled: () => settled,
    dispose() {
      disposal ??= (async () => {
        // ビルド中のファイルを削除しない。ビルドの失敗はbuildの呼び出し側に返している。
        await attempt?.result.catch(() => undefined);
        const results = await Promise.allSettled(
          Array.from(ownedDirectories, async (path) => {
            try {
              await assertPlainAppDirectory(dirname(path));
            } catch (error) {
              if (
                error instanceof Error &&
                'code' in error &&
                error.code === 'ENOENT'
              )
                return;
              throw error;
            }
            await rm(path, REMOVE_OPTIONS);
          }),
        );
        const failures = results.flatMap((result) =>
          result.status === 'rejected' ? [result.reason as unknown] : [],
        );
        if (failures.length > 0)
          throw new AggregateError(failures, 'appビルドの削除に失敗しました。');
      })();
      return disposal;
    },
  };
};

type VerificationAppBuild = ReturnType<typeof createVerificationAppBuild>;

/** 呼び出し元のビルドがあれば借り、ここで作ったビルドだけを破棄する。 */
export const createVerificationAppBuildScope = (
  worktreeRoot: string,
  sharedBuild?: VerificationAppBuild,
) => {
  const appBuild = sharedBuild ?? createVerificationAppBuild(worktreeRoot);
  return {
    appBuild,
    dispose: () => (isNil(sharedBuild) ? appBuild.dispose() : undefined),
  };
};

export type { VerificationAppBuild };
