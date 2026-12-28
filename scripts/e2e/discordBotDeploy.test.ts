import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  compareBot,
  fingerprintBot,
} from '../../.github/scripts/discord-bot/compare.cjs';

import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

// 実際の wrangler で束ねるので、既定の5秒では足りない
const BUNDLE_TIMEOUT_MS = 120_000;

const execFileAsync = promisify(execFile);

/** GitHub Actions の exec と同じ形で、実際のコマンドを動かす */
const realExec = {
  getExecOutput: async (command: string, args: string[]) => {
    const { stdout, stderr } = await execFileAsync(command, args, {
      env: {
        ...process.env,
        NODE_ENV: 'production',
        WRANGLER_SEND_METRICS: 'false',
      },
      // Windows の pnpm は .cmd なので、シェルを通さないと起動できない
      shell: process.platform === 'win32',
    });
    return { exitCode: 0, stdout, stderr };
  },
};

describe('Discord Botの中身の印', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'discord-bot-test-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it(
    '実際のBotは、変えずに作り直しても同じ印になる',
    async () => {
      const first = await fingerprintBot(realExec);
      expect(first).toMatch(/^[0-9a-f]{24}$/u);
      expect(await fingerprintBot(realExec)).toBe(first);
    },
    BUNDLE_TIMEOUT_MS,
  );

  it(
    'Botのフォルダーの外でも、読み込むコードが変われば印が変わり、読み込まないコードでは変わらない',
    async () => {
      const config = join(root, 'bot/wrangler.jsonc');
      const writeShared = (name: string, value: string) =>
        writeFile(join(root, 'shared', name), `export const value = ${value};`);
      const writeConfig = (cron: string) =>
        writeFile(
          config,
          JSON.stringify({
            name: 'bot',
            main: 'index.ts',
            compatibility_date: '2026-12-01',
            triggers: { crons: [cron] },
          }),
        );
      await mkdir(join(root, 'bot'));
      await mkdir(join(root, 'shared'));
      await writeFile(
        join(root, 'bot/index.ts'),
        `import { value } from '../shared/used';
export default { fetch: () => new Response(String(value)) };`,
      );
      await writeShared('used.ts', '1');
      await writeShared('unused.ts', '1');
      await writeConfig('*/10 * * * *');
      const before = await fingerprintBot(realExec, config);

      await writeShared('unused.ts', '2');
      expect(await fingerprintBot(realExec, config)).toBe(before);

      await writeShared('used.ts', '2');
      const codeChanged = await fingerprintBot(realExec, config);
      expect(codeChanged).not.toBe(before);

      await writeConfig('*/5 * * * *');
      expect(await fingerprintBot(realExec, config)).not.toBe(codeChanged);
    },
    BUNDLE_TIMEOUT_MS,
  );
});

describe('本番のDiscord Botとの比較', () => {
  type Output = { exitCode: number; stdout: string; stderr: string };
  const succeed = (stdout: string): Output => ({
    exitCode: 0,
    stdout,
    stderr: '',
  });
  const BUNDLE = 'export default {};';

  /** 束ねる処理は決まったファイルを書くだけにし、Cloudflare の返事を差し替える */
  const run = async (status: Output, tag?: string) => {
    const outputs = new Map<string, string>();
    const core = {
      setOutput: (name: string, value: string) => outputs.set(name, value),
      notice: vi.fn(),
      warning: vi.fn(),
    };
    const exec = {
      getExecOutput: async (_command: string, args: string[]) => {
        const outdir = args[args.indexOf('--outdir') + 1];
        if (args.includes('--dry-run') && !isNil(outdir)) {
          await writeFile(join(outdir, 'index.js'), BUNDLE);
          return succeed('');
        }
        if (args.includes('status')) return status;
        return succeed(JSON.stringify({ annotations: { 'workers/tag': tag } }));
      },
    };
    await compareBot({ core, exec });
    return {
      fingerprint: outputs.get('fingerprint'),
      changed: outputs.get('changed'),
      warned: core.warning.mock.calls.length > 0,
    };
  };
  const running = (...ids: string[]) =>
    succeed(
      JSON.stringify({ versions: ids.map((id) => ({ version_id: id })) }),
    );

  it('前に出したときの印が本番の版に残っていれば、変更なしにする', async () => {
    const { fingerprint } = await run(running('v1'));
    expect(await run(running('v1'), fingerprint)).toEqual({
      fingerprint,
      changed: 'false',
      warned: false,
    });
  });

  it.each([
    ['違う', 'other'],
    ['無い（手元から出した版など）', undefined],
  ])('本番の版の印が%sなら、変更ありにする', async (_name, tag) => {
    expect(await run(running('v1'), tag)).toMatchObject({
      changed: 'true',
      warned: false,
    });
  });

  it.each([
    ['版を読めない', { exitCode: 1, stdout: '', stderr: 'Unauthorized' }],
    ['返事が JSON でない', succeed('error')],
    ['2つの版が同時に動いている', running('v1', 'v2')],
  ])('%sときは、警告して変更ありにする', async (_name, status) => {
    const { fingerprint } = await run(running('v1'));
    expect(await run(status, fingerprint)).toMatchObject({
      changed: 'true',
      warned: true,
    });
  });
});
