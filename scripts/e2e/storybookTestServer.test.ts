import { isNil } from 'ramda';
import { afterEach, describe, expect, it } from 'vitest';

import {
  STORYBOOK_TEST_OUTPUT,
  storybookTestServerMarker,
  storybookTestServerUrl,
} from './storybookTestServer';

import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import type { AddressInfo } from 'node:net';

const repositoryRoot = process.cwd();
const ownRoot = join(repositoryRoot, 'worktree-a');
const otherRoot = join(repositoryRoot, 'worktree-b');

/** 起動中にポートを取られた自分のサーバーのつもりで、少し待ってから失敗で終わるコマンド。 */
const OWN_SERVER_EXIT_MS = 4000;
/** 自分のコマンドが動き始めたことを、Playwright が表示する stderr で知らせる合図。 */
const OWN_SERVER_STARTED = 'own-server-started';
const RACE_TEST_TIMEOUT_MS = 60_000;

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** 別の worktree の Storybook の出力（index.json とその worktree の印）を配信する。 */
const listenAsOtherWorktree = (port: number) =>
  new Promise<Server>((resolveServer) => {
    const served = new Set([
      '/index.json',
      `/${storybookTestServerMarker(otherRoot)}`,
    ]);
    const server = createServer((request, response) => {
      response.statusCode = served.has(request.url ?? '') ? 200 : 404;
      response.end('{}');
    });
    server.listen(port, '127.0.0.1', () => resolveServer(server));
  });

const isAddressInfo = (value: unknown): value is AddressInfo =>
  typeof value === 'object' && !isNil(value) && 'port' in value;

const freePort = () =>
  new Promise<number>((resolvePort) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = isAddressInfo(address) ? address.port : 0;
      server.close(() => resolvePort(port));
    });
  });

/**
 * Playwright の webServer で、自分のコマンドがまだ動いている間に別の worktree の preview が
 * 同じポートで立ったときの結末（終了コードと出力）を返す。
 */
const runPlaywrightDuringPortRace = async (url: (port: number) => string) => {
  const outputRoot = join(repositoryRoot, 'test-results');
  await mkdir(outputRoot, { recursive: true });
  const directory = await mkdtemp(join(outputRoot, 'storybook-test-server-'));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const port = await freePort();
  await writeFile(
    join(directory, 'playwright.config.mjs'),
    `export default ${JSON.stringify({
      testDir: '.',
      outputDir: './results',
      reporter: 'line',
      webServer: {
        command: `node -e "console.error('${OWN_SERVER_STARTED}'); setTimeout(() => process.exit(1), ${OWN_SERVER_EXIT_MS})"`,
        url: url(port),
        reuseExistingServer: false,
        timeout: RACE_TEST_TIMEOUT_MS / 2,
      },
    })};\n`,
  );
  await writeFile(
    join(directory, 'probe.spec.mjs'),
    "import { test } from '@playwright/test';\ntest('別の worktree のサーバーに対して流れる', () => {});\n",
  );
  const cli = createRequire(join(repositoryRoot, 'package.json')).resolve(
    '@playwright/test/cli',
  );
  const child = spawn(
    process.execPath,
    [cli, 'test', '--config', join(directory, 'playwright.config.mjs')],
    { cwd: directory, env: { ...process.env, CI: '' } },
  );
  let output = '';
  let notifyStarted = () => {};
  // 起動前の確認（ポートが空いているか）を過ぎ、自分のコマンドが動いている間に立てる。
  const started = new Promise<void>((resolveStarted) => {
    notifyStarted = resolveStarted;
  });
  const collect = (data: Buffer) => {
    output += String(data);
    if (output.includes(OWN_SERVER_STARTED)) notifyStarted();
  };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  const exited = new Promise<number>((resolveExit) =>
    child.once('close', (code) => resolveExit(code ?? 1)),
  );
  await Promise.race([started, exited]);
  const other = await listenAsOtherWorktree(port);
  cleanups.push(
    () => new Promise((resolveClose) => other.close(() => resolveClose())),
  );
  return { exitCode: await exited, output };
};

describe('Storybookのテスト用サーバーの印', () => {
  it('同じworktreeなら同じ名前、別のworktreeなら違う名前になる', () => {
    expect(storybookTestServerMarker(ownRoot)).toBe(
      storybookTestServerMarker(join(ownRoot, '.')),
    );
    expect(storybookTestServerMarker(ownRoot)).not.toBe(
      storybookTestServerMarker(otherRoot),
    );
  });

  it.runIf(process.platform === 'win32')(
    'Windowsでは大文字と小文字の違うパスを同じworktreeとみなす',
    () => {
      expect(storybookTestServerMarker(ownRoot.toUpperCase())).toBe(
        storybookTestServerMarker(ownRoot.toLowerCase()),
      );
    },
  );

  it('印はビルドの出力先に置かれる前提で、URLはその名前を指す', () => {
    expect(STORYBOOK_TEST_OUTPUT).toBe(
      'node_modules/.cache/storybook-browser-tests',
    );
    expect(storybookTestServerUrl(ownRoot, 6007)).toBe(
      `http://127.0.0.1:6007/${storybookTestServerMarker(ownRoot)}`,
    );
  });
});

describe('別のworktreeのStorybookが同じポートで立ったとき', () => {
  it(
    'index.json を待つと、別のworktreeのサーバーに対してテストが流れて通ってしまう',
    async () => {
      const { exitCode, output } = await runPlaywrightDuringPortRace(
        (port) => `http://127.0.0.1:${port}/index.json`,
      );
      expect(output).toContain('1 passed');
      expect(exitCode).toBe(0);
    },
    RACE_TEST_TIMEOUT_MS,
  );

  it(
    '自分のworktreeの印を待つと、テストを流さずに起動の失敗で止まる',
    async () => {
      const { exitCode, output } = await runPlaywrightDuringPortRace((port) =>
        storybookTestServerUrl(ownRoot, port),
      );
      expect(output).toContain('was not able to start');
      expect(output).not.toContain('1 passed');
      expect(exitCode).not.toBe(0);
    },
    RACE_TEST_TIMEOUT_MS,
  );
});
