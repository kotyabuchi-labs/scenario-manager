import { describe, expect, it } from 'vitest';

import { localCommandEnvironment } from './environmentCommands';
import { resolveStorybookVerificationCli } from './storybookVerificationCli';

import { execFile } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';

// 入っている vite の版を正とし、依存を上げるたびにテストを書き換えずに済むようにする
const viteVersion: unknown = JSON.parse(
  readFileSync(
    createRequire(import.meta.url).resolve('vite/package.json'),
    'utf8',
  ),
).version;

describe('installed Storybook/Vite CLI', () => {
  it.each([
    'storybook',
    'vite',
  ] as const)('%sの宣言entryをNodeで起動できる', async (name) => {
    const root = realpathSync(process.cwd());
    const cli = resolveStorybookVerificationCli(root, name);
    expect(lstatSync(cli).isFile()).toBe(true);
    const { stdout } = await promisify(execFile)(
      process.execPath,
      name === 'storybook' ? [cli, 'build', '--help'] : [cli, '--version'],
      {
        cwd: root,
        env: localCommandEnvironment(process.env),
        windowsHide: true,
        timeout: 15_000,
      },
    );
    if (name === 'storybook') expect(stdout).toMatch(/--output-dir/);
    else expect(stdout).toContain(`vite/${String(viteVersion)} `);
  }, 20_000);
});
