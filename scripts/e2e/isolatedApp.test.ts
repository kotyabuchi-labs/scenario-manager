import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runLocalCommand } from './environmentCommands';
import { ownedAppFixture, readBuildId } from './fixtures/isolatedApp';
import { withIsolatedApp } from './isolatedApp';
import { createVerificationAppBuild } from './verificationAppBuild';

import { EventEmitter } from 'node:events';
import {
  existsSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const network = vi.hoisted(() => ({ isOccupied: false, closes: 0 }));
vi.mock('./environmentCommands', () => ({ runLocalCommand: vi.fn() }));
vi.mock('node:net', () => ({
  createServer: () => {
    const emitter = new EventEmitter();
    return Object.assign(emitter, {
      listen(_options: unknown, callback: () => void) {
        if (network.isOccupied)
          queueMicrotask(() => emitter.emit('error', new Error('EADDRINUSE')));
        else queueMicrotask(callback);
      },
      close(callback: (error?: Error) => void) {
        network.closes++;
        callback();
      },
    });
  },
}));
const roots: string[] = [];
const setup = () => {
  const fixture = ownedAppFixture();
  roots.push(fixture.root);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response('ready', {
          headers: {
            'x-scenario-e2e-build-id': readBuildId(
              vi.mocked(runLocalCommand).mock.calls,
            ),
          },
        }),
    ),
  );
  return fixture;
};
const mockCommands = () => {
  const state = { finishServer: () => {}, didClose: false };
  vi.mocked(runLocalCommand).mockImplementation(
    async (_tool, args, options) => {
      if (args[1] === 'build') return '';
      return new Promise<string>((resolve) => {
        state.finishServer = () => {
          state.didClose = true;
          resolve('');
        };
        options.signal?.addEventListener('abort', state.finishServer, {
          once: true,
        });
      });
    },
  );
  return state;
};
beforeEach(() => {
  vi.resetAllMocks();
  network.isOccupied = false;
  network.closes = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const root of roots.splice(0)) {
    if (!root.startsWith(join(realpathSync(tmpdir()), 'e2e-isolated-app-')))
      throw new Error('テスト一時領域以外は削除しません。');
    rmSync(root, { recursive: true, force: true });
  }
});

describe('所有Next production process', () => {
  it('build後に固定host/portで起動し、利用者公開envとsignalだけをoperationへ渡す', async () => {
    const fixture = setup();
    const server = mockCommands();
    const operation = vi.fn(async (context) => {
      expect(context.baseURL).toBe('http://127.0.0.1:23100');
      expect(context.signal.aborted).toBe(false);
      expect(context.env.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe(
        fixture.connection.anonKey,
      );
      expect(context.env).not.toHaveProperty('SUPABASE_SERVICE_ROLE_KEY');
    });
    try {
      await withIsolatedApp(
        fixture.connection,
        fixture.appBuild,
        new AbortController().signal,
        operation,
      );
      expect(existsSync(fixture.appBuild.distDirectory)).toBe(true);
      expect(existsSync(fixture.appBuild.tsconfigPath)).toBe(true);
    } finally {
      await fixture.appBuild.dispose();
    }
    expect(operation).toHaveBeenCalledTimes(1);
    expect(server.didClose).toBe(true);
    expect(network.closes).toBe(2);
    const calls = vi.mocked(runLocalCommand).mock.calls;
    const buildId = readBuildId(calls);
    expect(buildId).toMatch(/^[a-f0-9]{12}$/);
    expect(buildId).toBe(fixture.appBuild.buildId);
    const env = expect.objectContaining({
      SCENARIO_E2E_BUILD_ID: buildId,
      SCENARIO_E2E_RUN_ID: fixture.connection.manifest.runId,
    });
    expect(calls).toEqual([
      ...[
        {
          args: [
            fixture.viteCLI,
            'build',
            '--config',
            'src/spa/vite.config.ts',
          ],
          log: 'screens-build.private.log',
        },
        { args: [fixture.nextCLI, 'build'], log: 'build.private.log' },
      ].map(({ args, log }) => [
        'node',
        args,
        expect.objectContaining({
          cwd: fixture.root,
          env,
          log: join(fixture.workdir, 'app', log),
        }),
      ]),
      [
        'node',
        [
          fixture.nextCLI,
          'start',
          '--hostname',
          '127.0.0.1',
          '--port',
          '23100',
          '--keepAliveTimeout',
          '600000',
        ],
        expect.objectContaining({
          env,
          shouldAllowAbort: true,
          log: join(fixture.workdir, 'app', 'server.private.log'),
        }),
      ],
    ]);
    expect(calls[0]?.[2]).not.toHaveProperty('shouldAllowAbort');
    expect(fixture.readStatus()).toMatchObject({
      runId: fixture.connection.manifest.runId,
      buildId,
      status: 'passed',
      phase: 'finished',
      failures: [],
    });
  });

  it('ビルドID別に出力先と相対パスのtsconfigを用意し、元configを保つ', async () => {
    const fixture = setup();
    const original = '{"compilerOptions":{"strict":true}}';
    writeFileSync(join(fixture.root, 'tsconfig.json'), original);
    writeFileSync(join(fixture.root, 'next-env.d.ts'), '// before');
    mockCommands();
    const command = vi.mocked(runLocalCommand).getMockImplementation();
    if (isNil(command)) throw new Error('command mockがありません。');
    vi.mocked(runLocalCommand).mockImplementationOnce(async (...args) => {
      const buildId = readBuildId([args]);
      const distDir = join(fixture.root, '.next-e2e', `build-${buildId}`);
      expect(statSync(distDir).isDirectory()).toBe(true);
      writeFileSync(join(fixture.root, 'next-env.d.ts'), '// generated');
      return command(...args);
    });
    const { buildId, tsconfigPath } = fixture.appBuild;
    const root = '../../../..';
    expect(tsconfigPath).toBe(
      join(
        fixture.root,
        'test-results',
        'environments',
        'builds',
        buildId,
        'tsconfig.json',
      ),
    );
    await fixture.runApp(new AbortController().signal, async () => {
      const config: unknown = JSON.parse(readFileSync(tsconfigPath, 'utf8'));
      expect(config).toMatchObject({
        extends: `${root}/tsconfig.json`,
        include: [
          `${root}/next-env.d.ts`,
          `${root}/src/**/*.ts`,
          `${root}/src/**/*.tsx`,
          `${root}/next.config.ts`,
          `${root}/.next-e2e/build-${buildId}/types/**/*.ts`,
        ],
        exclude: [
          `${root}/node_modules`,
          `${root}/test-results`,
          `${root}/styled-system/**/*.d.ts`,
          `${root}/styled-system/**/*.js`,
          `${root}/styled-system/**/*.mjs`,
        ],
      });
    });
    expect(readFileSync(join(fixture.root, 'tsconfig.json'), 'utf8')).toBe(
      original,
    );
    expect(fixture.readStatus()).toMatchObject({
      status: 'passed',
      nextEnvChanged: true,
    });
  });

  it('operation終了後も所有serverの実closeが完了するまで返さない', async () => {
    const fixture = setup();
    let close = () => {};
    let announced = () => {};
    const stopping = new Promise<void>((resolve) => {
      announced = resolve;
    });
    vi.mocked(runLocalCommand).mockImplementation(
      async (_tool, args, options) => {
        if (args[1] === 'build') return '';
        return new Promise<string>((resolve) => {
          close = () => resolve('');
          options.signal?.addEventListener('abort', announced, { once: true });
        });
      },
    );
    let hasReturned = false;
    const result = fixture
      .runApp(new AbortController().signal, async () => {})
      .then(() => {
        hasReturned = true;
      });
    await stopping;
    expect(hasReturned).toBe(false);
    expect(existsSync(fixture.appBuild.distDirectory)).toBe(true);
    expect(existsSync(fixture.appBuild.tsconfigPath)).toBe(true);
    close();
    await result;
    expect(hasReturned).toBe(true);
    expect(existsSync(fixture.appBuild.distDirectory)).toBe(false);
    expect(existsSync(dirname(fixture.appBuild.tsconfigPath))).toBe(false);
  });

  it('operation失敗とserver log/停止失敗を両方報告しraw errorを公開しない', async () => {
    const fixture = setup();
    vi.mocked(runLocalCommand).mockImplementation(
      async (_tool, args, options) => {
        if (args[1] === 'build') return '';
        return new Promise<string>((_resolve, reject) =>
          options.signal?.addEventListener(
            'abort',
            () => reject(new Error('private-log-secret')),
            { once: true },
          ),
        );
      },
    );
    const error = await fixture
      .runApp(new AbortController().signal, async () => {
        throw new Error('private-operation-secret');
      })
      .catch((value: unknown) => value);
    expect(String(error)).toContain('operation, server-stop');
    expect(String(error)).not.toContain('secret');
    expect(fixture.readStatus()).toMatchObject({
      status: 'failed',
      failures: ['operation', 'server-stop'],
    });
  });

  it('server異常終了をoperationへ中断通知し、operation終了後に失敗を返す', async () => {
    const fixture = setup();
    const server = mockCommands();
    let hasOperationClosed = false;
    await expect(
      fixture.runApp(new AbortController().signal, async ({ signal }) => {
        await new Promise<void>((resolve) => {
          signal.addEventListener(
            'abort',
            () => {
              hasOperationClosed = true;
              resolve();
            },
            { once: true },
          );
          server.finishServer();
        });
      }),
    ).rejects.toThrow('server-exit');
    expect(hasOperationClosed).toBe(true);
  });

  it('build失敗ではstartせず、秘密を含む子errorを段階に置き換える', async () => {
    const fixture = setup();
    vi.mocked(runLocalCommand).mockImplementationOnce(async () => {
      writeFileSync(join(fixture.root, 'next-env.d.ts'), '// generated');
      throw new Error('private-build-secret');
    });
    await expect(
      fixture.runApp(new AbortController().signal, async () => {}),
    ).rejects.toThrow('build');
    expect(runLocalCommand).toHaveBeenCalledTimes(1);
    expect(fixture.readStatus()).toMatchObject({
      status: 'failed',
      nextEnvChanged: true,
    });
    expect(JSON.stringify(fixture.readStatus())).not.toContain('secret');
    expect(existsSync(fixture.appBuild.distDirectory)).toBe(false);
    expect(existsSync(dirname(fixture.appBuild.tsconfigPath))).toBe(false);
  });

  it('next startの失敗後はoperationへ進まず、所有ビルドを破棄する', async () => {
    const fixture = setup();
    vi.mocked(runLocalCommand)
      .mockResolvedValueOnce('')
      .mockResolvedValueOnce('')
      .mockRejectedValueOnce(new Error('private-server-error'));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('starting')),
    );
    const operation = vi.fn();
    await expect(
      fixture.runApp(new AbortController().signal, operation),
    ).rejects.toThrow('server-exit');
    expect(operation).not.toHaveBeenCalled();
    expect(fixture.readStatus()).toMatchObject({
      status: 'failed',
      failures: ['server-exit', 'readiness', 'server-stop'],
    });
    expect(existsSync(fixture.appBuild.distDirectory)).toBe(false);
    expect(existsSync(dirname(fixture.appBuild.tsconfigPath))).toBe(false);
  });

  it.each([
    'port',
    'lock',
    'hash',
    'lease',
    'version',
    'occupied',
  ] as const)('%sの事前確認に失敗したら既存serverへ接続しない', async (fault) => {
    const fixture = setup();
    if (fault === 'port') {
      fixture.runtime.additionalPorts = [];
      fixture.saveRuntime();
    }
    if (fault === 'lock') {
      fixture.runtime.lockFiles = [];
      fixture.saveRuntime();
    }
    if (fault === 'hash') {
      for (const record of fixture.runtime.lockFiles)
        record.contentsHash = '0'.repeat(64);
      fixture.saveRuntime();
    }
    if (fault === 'lease')
      fixture.connection.lease.ownerNonce =
        '00000000-0000-4000-8000-000000000001';
    if (fault === 'version')
      writeFileSync(fixture.nextPackage, '{"version":"16.2.0"}');
    if (fault === 'occupied') network.isOccupied = true;
    const operation = vi.fn();
    await expect(
      fixture.runApp(new AbortController().signal, operation),
    ).rejects.toThrow('preflight');
    expect(runLocalCommand).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(operation).not.toHaveBeenCalled();
  });

  it('同じrunのapp保存先が存在する場合は再起動しない', async () => {
    const fixture = setup();
    mockCommands();
    await fixture.runApp(new AbortController().signal, async () => {});
    vi.mocked(runLocalCommand).mockClear();
    const otherBuild = createVerificationAppBuild(fixture.root);
    await expect(
      withIsolatedApp(
        fixture.connection,
        otherBuild,
        new AbortController().signal,
        async () => {},
      ).finally(() => otherBuild.dispose()),
    ).rejects.toThrow('preflight');
    expect(runLocalCommand).not.toHaveBeenCalled();
  });

  it('中断済み入力ではbuild/serverを起動しない', async () => {
    const fixture = setup();
    const controller = new AbortController();
    controller.abort();
    await expect(
      fixture.runApp(controller.signal, async () => {}),
    ).rejects.toThrow('preflight');
    expect(runLocalCommand).not.toHaveBeenCalled();
  });

  it('runtimeのapp portとworktree予約を実fileのinode/hashで確認する', async () => {
    const fixture = setup();
    const record = fixture.runtime.lockFiles[0];
    if (isNil(record)) throw new Error('port lock fixtureがありません。');
    const contents = readFileSync(record.path);
    rmSync(record.path);
    writeFileSync(record.path, contents);
    record.ino = '0';
    fixture.saveRuntime();
    await expect(
      fixture.runApp(new AbortController().signal, async () => {}),
    ).rejects.toThrow('preflight');
    expect(runLocalCommand).not.toHaveBeenCalled();
  });
});
