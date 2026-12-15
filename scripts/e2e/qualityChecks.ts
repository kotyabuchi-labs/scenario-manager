import { z } from 'zod';

import {
  localCommandEnvironment,
  runLocalCommand,
} from './environmentCommands';

import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

export const CHECKS = [
  ['check:ci', '@biomejs/biome/bin/biome', ['check'], 'biome check'],
  [
    'typecheck',
    '@typescript/native/bin/tsc',
    ['--noEmit'],
    'next typegen && node node_modules/@typescript/native/bin/tsc --noEmit',
  ],
  [
    'test:unit',
    'vitest/vitest.mjs',
    ['run', '--config', 'vitest.config.ts'],
    'vitest run --config vitest.config.ts',
  ],
  [
    'test:e2e-tools',
    'vitest/vitest.mjs',
    ['run', '--config', 'scripts/e2e/vitest.config.ts'],
    'vitest run --config scripts/e2e/vitest.config.ts',
  ],
] as const;
const packageScripts = z.object({ scripts: z.record(z.string(), z.string()) });

type QualityCheck = (typeof CHECKS)[number][0];
type QualityCheckStatus = 'running' | 'passed' | 'failed';

/**
 * `exports` で bin を公開しないパッケージ（TypeScript 7 等）もあるため、
 * package.json の位置からエントリーのパスを組み立てる。
 */
const resolveEntry = (require: NodeJS.Require, entry: string) => {
  const segments = entry.split('/');
  const name = segments.slice(0, entry.startsWith('@') ? 2 : 1).join('/');
  return join(
    dirname(require.resolve(`${name}/package.json`)),
    entry.slice(name.length + 1),
  );
};

/** 固定の検査名。CLIの引数とCIのquality jobのmatrixはこの名前と一致させる。 */
export const QUALITY_CHECK_NAMES = CHECKS.map(([name]) => name);

/**
 * package scriptsと同じreadonly lint・型・純粋testをshellなしで順に実行する。
 * `checks` で一部だけ流す場合も、全検査のpackage scriptが固定コマンドであることは照合する。
 */
export const runQualityChecks = async (input: {
  root: string;
  directory: string;
  signal: AbortSignal;
  env?: NodeJS.ProcessEnv;
  checks?: readonly QualityCheck[];
  checkpoint?: (name: QualityCheck) => Promise<void>;
  onStage?: (name: QualityCheck, status: QualityCheckStatus) => void;
}) => {
  const { root, directory, signal, checkpoint, onStage } = input;
  signal.throwIfAborted();
  const manifest = join(root, 'package.json');
  const { scripts } = packageScripts.parse(
    JSON.parse(await readFile(manifest, 'utf8')),
  );
  if (CHECKS.some(([name, , , expected]) => scripts[name] !== expected))
    throw new Error('quality用のpackage scriptsが固定コマンドと一致しません。');
  const require = createRequire(manifest);
  const env = localCommandEnvironment(input.env ?? process.env);
  const selected = new Set(input.checks ?? QUALITY_CHECK_NAMES);
  for (const [name, entry, args] of CHECKS) {
    if (!selected.has(name)) continue;
    signal.throwIfAborted();
    onStage?.(name, 'running');
    try {
      try {
        if (name === 'typecheck') {
          // 別ワークツリーの型や古いビルド結果を参照しないよう、この検査で生成する。
          await runLocalCommand(
            'node',
            [require.resolve('next/dist/bin/next'), 'typegen'],
            {
              cwd: root,
              env,
              signal,
              log: join(directory, 'next-typegen.log'),
            },
          );
        }
        await runLocalCommand('node', [resolveEntry(require, entry), ...args], {
          cwd: root,
          env,
          signal,
          log: join(directory, `${name.replace(':', '-')}.log`),
        });
      } finally {
        signal.throwIfAborted();
        await checkpoint?.(name);
      }
      onStage?.(name, 'passed');
    } catch (error) {
      onStage?.(name, 'failed');
      throw error;
    }
  }
};

export type { QualityCheck, QualityCheckStatus };
