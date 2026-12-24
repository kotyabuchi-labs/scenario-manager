import { defineConfig } from '@playwright/test';
import { isNil } from 'ramda';

import { ISOLATED_STORYBOOK_PORT } from '../e2e/isolatedRuntime';
import {
  STORYBOOK_TEST_OUTPUT,
  storybookTestServerUrl,
} from '../scripts/e2e/storybookTestServer';
import {
  playwrightVerificationReporter,
  readVerificationContext,
} from '../scripts/e2e/verificationContext';

import { fileURLToPath } from 'node:url';

const isVerification = !isNil(readVerificationContext());
const root = fileURLToPath(new URL('..', import.meta.url));

// アプリの認証・共有DBを使わず、Storybookの部品だけをブラウザーで検証する。
export default defineConfig({
  testDir: './tests',
  outputDir: '../test-results/storybook',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 2,
  // 確定と取り消しを続けて確かめる長いテストは、手元でも20秒ほどかかる。isolated と同じ上限にする。
  timeout: 60_000,
  reporter: [
    ['list'],
    ...playwrightVerificationReporter(
      '../scripts/e2e/reporters/results.ts',
      'storybook',
    ),
  ],
  use: {
    baseURL: `http://127.0.0.1:${ISOLATED_STORYBOOK_PORT}`,
    browserName: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    cwd: root,
    // 開発中の依存関係の再最適化を避け、ビルドしたものを検証する。ビルドは入力が前回の成功時から
    // 変わったときだけ作り直す（CI と E2E_FORCE_BUILD=1 では必ず作る。品質ゲートの検証モードは毎回作る）。
    // 通常のStorybookとはポートを分け、起動中の古い画面を使い回さない。
    command: isVerification
      ? 'node --import tsx scripts/e2e/storybookVerificationServer.ts'
      : `node --import tsx scripts/e2e/cachedBuild.ts storybook && pnpm exec vite preview --outDir ${STORYBOOK_TEST_OUTPUT} --host 127.0.0.1 --port ${ISOLATED_STORYBOOK_PORT} --strictPort`,
    // 別の worktree の preview が同じポートで先に立っても、それを待ち受けの完了とみなさない。
    // 待つのはこの worktree のビルドが書く印で、ほかの preview では 404 になる。
    url: isVerification
      ? `http://127.0.0.1:${ISOLATED_STORYBOOK_PORT}/index.json`
      : storybookTestServerUrl(root, ISOLATED_STORYBOOK_PORT),
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
