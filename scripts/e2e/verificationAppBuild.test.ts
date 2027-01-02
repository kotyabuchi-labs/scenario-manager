import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runLocalCommand } from './environmentCommands';
import { appFixture } from './fixtures/isolatedApp';
import { createVerificationAppBuild } from './verificationAppBuild';

import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

vi.mock('./environmentCommands', () => ({ runLocalCommand: vi.fn() }));
vi.mock('node:fs/promises', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs/promises')>()),
  rm: vi.fn(),
}));

const fs =
  await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
const roots: string[] = [];
const setup = () => {
  const fixture = appFixture();
  roots.push(fixture.root);
  const owner = createVerificationAppBuild(fixture.root);
  const options = {
    signal: new AbortController().signal,
    log: join(fixture.workdir, 'app', 'build.private.log'),
  };
  return { ...fixture, owner, options };
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(runLocalCommand).mockResolvedValue('');
  vi.mocked(rm).mockImplementation(fs.rm);
});

afterEach(() => {
  for (const root of roots.splice(0)) {
    if (!root.startsWith(join(realpathSync(tmpdir()), 'e2e-isolated-app-')))
      throw new Error('テスト一時領域以外は削除しません。');
    rmSync(root, { recursive: true, force: true });
  }
});

describe('検証用Nextビルドの所有者', () => {
  it('同時呼び出しでも同じPromiseを返し、成功後もビルドし直さない', async () => {
    const { owner, connection, options, nextCLI } = setup();
    let finishBuild = () => {};
    const blocked = new Promise<string>((resolve) => {
      finishBuild = () => resolve('');
    });
    vi.mocked(runLocalCommand).mockReturnValue(blocked);
    const onBuild = vi.fn();
    const buildOptions = { ...options, onBuild };
    try {
      const first = owner.build(connection, buildOptions);
      const concurrent = owner.build(structuredClone(connection), buildOptions);
      finishBuild();
      expect(concurrent).toBe(first);
      const result = await first;
      expect(result).toEqual({ nextCLI, nextEnvChanged: false });
      expect(await owner.build(connection, buildOptions)).toBe(result);
      expect(onBuild).toHaveBeenCalledOnce();
      // 移した画面（Vite）と Next.js を1回ずつ
      expect(runLocalCommand).toHaveBeenCalledTimes(2);
    } finally {
      finishBuild();
      await owner.dispose();
    }
  });

  it('移した画面を Next.js より先に作り、破棄のときに消す', async () => {
    const { root, owner, connection, options, nextCLI, viteCLI } = setup();
    const screens = join(root, 'public', `spa-${owner.buildId}`);
    const other = join(root, 'public', 'spa');
    mkdirSync(other, { recursive: true });
    mkdirSync(dirname(options.log), { recursive: true });
    vi.mocked(runLocalCommand).mockImplementation(async (_, [cli], { log }) => {
      // 本物と同じく、もうあるログには書けない
      await fs.writeFile(log ?? '', '', { flag: 'wx' });
      if (cli === viteCLI) mkdirSync(screens, { recursive: true });
      else expect(existsSync(screens)).toBe(true);
      return '';
    });
    await owner.build(connection, options);
    expect(
      vi.mocked(runLocalCommand).mock.calls.map(([, args]) => args),
    ).toEqual([
      [viteCLI, 'build', '--config', 'src/spa/vite.config.ts'],
      [nextCLI, 'build'],
    ]);

    await owner.dispose();
    expect(existsSync(screens)).toBe(false);
    // 手元のビルドは消さない
    expect(existsSync(other)).toBe(true);
  });

  it.each([
    'apiUrl',
    'anonKey',
  ] as const)('%sが異なる接続では失敗し、再ビルドしない', async (field) => {
    const { owner, connection, options } = setup();
    const changed = structuredClone(connection);
    if (field === 'apiUrl') changed.manifest.apiUrl += '/other';
    else changed.anonKey += '-other';
    try {
      const initial = owner.build(connection, options);
      await expect(owner.build(changed, options)).rejects.toThrow(
        '公開設定が一致しません',
      );
      const result = await initial;
      await expect(owner.build(changed, options)).rejects.toThrow(
        '公開設定が一致しません',
      );
      expect(await owner.build(connection, options)).toBe(result);
      expect(runLocalCommand).toHaveBeenCalledTimes(2);
    } finally {
      await owner.dispose();
    }
  });

  it.each([
    '失敗',
    '中断',
  ])('初回の%sを保持し、次の呼び出しでは再ビルドしない', async (mode) => {
    const { owner, connection, options } = setup();
    const controller = new AbortController();
    const failure = new Error('build command error');
    vi.mocked(runLocalCommand).mockImplementation(async () => {
      if (mode === '中断') controller.abort(failure);
      else throw failure;
      return '';
    });
    try {
      const first = owner.build(connection, {
        ...options,
        signal: controller.signal,
      });
      await expect(first).rejects.toBe(failure);
      expect(owner.build(connection, options)).toBe(first);
      await expect(owner.build(connection, options)).rejects.toBe(failure);
      expect(runLocalCommand).toHaveBeenCalledTimes(1);
    } finally {
      await owner.dispose();
    }
  });

  it('ビルド前の破棄ではディレクトリを操作せず、その後のビルドを拒否する', async () => {
    const { owner, connection, options } = setup();
    mkdirSync(owner.distDirectory, { recursive: true });
    await owner.dispose();
    await owner.dispose();
    expect(rm).not.toHaveBeenCalled();
    expect(existsSync(owner.distDirectory)).toBe(true);
    await expect(owner.build(connection, options)).rejects.toThrow('破棄済み');
    expect(runLocalCommand).not.toHaveBeenCalled();
  });

  it('準備途中で失敗したら所有する出力だけを消す', async () => {
    const { owner, connection, options } = setup();
    mkdirSync(dirname(owner.tsconfigPath), { recursive: true });
    writeFileSync(owner.tsconfigPath, 'existing config');
    try {
      await expect(owner.build(connection, options)).rejects.toMatchObject({
        code: 'EEXIST',
      });
      expect(existsSync(owner.distDirectory)).toBe(true);
    } finally {
      await owner.dispose();
    }
    expect(runLocalCommand).not.toHaveBeenCalled();
    expect(existsSync(owner.distDirectory)).toBe(false);
    expect(readFileSync(owner.tsconfigPath, 'utf8')).toBe('existing config');
  });

  it('一時的な拒否の再試行をrmに委ね、削除後のdisposeは何もしない', async () => {
    const { owner, connection, options } = setup();
    const busy = Object.assign(new Error('一時的な拒否'), { code: 'EBUSY' });
    vi.mocked(rm).mockImplementation(async (path, removalOptions) => {
      // Nodeのrmが内部で一時的な拒否から復帰する境界を模擬する。
      if (
        !removalOptions?.recursive ||
        (removalOptions.maxRetries ?? 0) <= 0 ||
        (removalOptions.retryDelay ?? 0) <= 0
      )
        throw busy;
      await fs.rm(path, removalOptions);
    });
    await owner.build(connection, options);
    const first = owner.dispose();
    expect(owner.dispose()).toBe(first);
    await first;
    await owner.dispose();
    expect(rm).toHaveBeenCalledTimes(2);
    expect(existsSync(owner.distDirectory)).toBe(false);
    expect(existsSync(dirname(owner.tsconfigPath))).toBe(false);
  });

  it('出力の削除が失敗し続けてもtsconfigは削除し、原因を返す', async () => {
    const { owner, connection, options } = setup();
    const busy = Object.assign(new Error('出力を削除できません'), {
      code: 'EBUSY',
    });
    vi.mocked(rm).mockImplementation(async (path, removalOptions) => {
      if (path === owner.distDirectory) throw busy;
      await fs.rm(path, removalOptions);
    });
    await owner.build(connection, options);
    await expect(owner.dispose()).rejects.toMatchObject({ errors: [busy] });
    await expect(owner.dispose()).rejects.toMatchObject({ errors: [busy] });
    expect(rm).toHaveBeenCalledTimes(2);
    expect(existsSync(owner.distDirectory)).toBe(true);
    expect(existsSync(dirname(owner.tsconfigPath))).toBe(false);
  });
});
