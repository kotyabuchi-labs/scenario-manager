import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { runQualityCheckCli } from './qualityCheckCli';
import { runQualityChecks } from './qualityChecks';

import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('./qualityChecks', async (original) => ({
  ...(await original<typeof import('./qualityChecks')>()),
  runQualityChecks: vi.fn(),
}));

const root = 'fixture-root';
const env = { ...process.env, GITHUB_ACTIONS: 'true' };
const write = vi.fn<(text: string) => void>();
let directories: string[] = [];

beforeEach(() => {
  vi.resetAllMocks();
  directories = [];
  vi.mocked(runQualityChecks).mockImplementation(async ({ directory }) => {
    directories.push(directory);
    writeFileSync(join(directory, 'check.log'), 'Tests 3 passed\n');
    return { e2eToolsExecutedTests: null };
  });
});

afterEach(() => {
  for (const directory of directories)
    expect(existsSync(directory)).toBe(false);
});

it.each([
  'test:unit',
  'test:e2e-tools',
])('指定した1検査 %s だけを固定コマンドで実行し、logを出力する', async (check) => {
  await expect(runQualityCheckCli([check], root, env, write)).resolves.toBe(0);
  expect(runQualityChecks).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ root, env, checks: [check] }),
  );
  expect(vi.mocked(runQualityChecks).mock.calls[0]?.[0]).not.toHaveProperty(
    'e2eTools',
  );
  expect(write).toHaveBeenCalledWith('Tests 3 passed\n');
});

it('検査の失敗では1を返し、原因を追えるようlogを出力する', async () => {
  vi.mocked(runQualityChecks).mockImplementationOnce(async ({ directory }) => {
    directories.push(directory);
    writeFileSync(join(directory, 'test-unit.log'), 'Tests 1 failed\n');
    throw new Error('nodeの実行に失敗しました。');
  });
  await expect(
    runQualityCheckCli(['test:unit'], root, env, write),
  ).resolves.toBe(1);
  expect(write).toHaveBeenCalledWith('Tests 1 failed\n');
});

it('検査が複数のlogを書いたら全件を出力し、例外の理由も出力する', async () => {
  vi.mocked(runQualityChecks).mockImplementationOnce(async ({ directory }) => {
    directories.push(directory);
    writeFileSync(join(directory, 'next-typegen.log'), 'typegen failed\n');
    throw new Error('next-typegenが失敗しました。');
  });
  await expect(
    runQualityCheckCli(['typecheck'], root, env, write),
  ).resolves.toBe(1);
  expect(write).toHaveBeenCalledWith('typegen failed\n');
  expect(write).toHaveBeenCalledWith(
    expect.stringContaining('next-typegenが失敗しました。'),
  );
});

it('logを書く前に失敗しても理由を出力し、中断の待ち受けを残さない', async () => {
  const listeners = [
    process.listenerCount('SIGINT'),
    process.listenerCount('SIGTERM'),
  ];
  vi.mocked(runQualityChecks).mockImplementationOnce(async ({ directory }) => {
    directories.push(directory);
    throw new Error('quality用のpackage scriptsが固定コマンドと一致しません。');
  });
  await expect(
    runQualityCheckCli(['test:unit'], root, env, write),
  ).resolves.toBe(1);
  expect(write).toHaveBeenCalledWith(
    expect.stringContaining('固定コマンドと一致しません'),
  );
  expect([
    process.listenerCount('SIGINT'),
    process.listenerCount('SIGTERM'),
  ]).toEqual(listeners);
});

it.each([
  [[]],
  [['test:unit', 'extra']],
  [['--config=other']],
  [['test:storybook']],
  [['test:unit:3']],
])('固定の検査名1つ以外の引数%jでは何も実行しない', async (args) => {
  await expect(runQualityCheckCli(args, root, env, write)).resolves.toBe(2);
  expect(runQualityChecks).not.toHaveBeenCalled();
});

it.each([
  ['test:unit:1', '1/2'],
  ['test:unit:2', '2/2'],
] as const)('CIのUnit検査 %s は固定されたVitest分割を渡す', async (check, unitShard) => {
  await expect(runQualityCheckCli([check], root, env, write)).resolves.toBe(0);
  expect(runQualityChecks).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      checks: ['test:unit'],
      unitShard,
    }),
  );
});
