import { defineConfig } from '@playwright/test';
import { isNil } from 'ramda';

import { DESKTOP_DEVICE, MOBILE_DEVICE } from './e2e/devices';
import {
  SHARED_SEED_STATE_FILE,
  SHARED_SEED_WORKERS,
  sharedSeedProjectSchema,
} from './e2e/fixtures/sharedSeedSchema';
import { ISOLATED_BASE_URL } from './e2e/isolatedRuntime';
import { playwrightVerificationReporter } from './scripts/e2e/verificationContext';

const runId = process.env.SCENARIO_E2E_RUN_ID ?? 'unconfigured';
if (runId !== 'unconfigured' && !/^[a-f0-9]{12}$/.test(runId))
  throw new Error('専用run IDが不正です。');
const project = process.env.SCENARIO_E2E_SHARED_SEED_PROJECT;
const selected = isNil(project)
  ? undefined
  : sharedSeedProjectSchema.parse(project);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: true,
  workers: isNil(selected) ? 1 : SHARED_SEED_WORKERS[selected],
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  globalSetup: './scripts/e2e/sharedSeedSetup.ts',
  outputDir: `test-results/shared-seed/${runId}/artifacts`,
  reporter: [
    ['list'],
    ['./scripts/e2e/reporters/connectionFailures.ts'],
    ...playwrightVerificationReporter(
      './scripts/e2e/reporters/results.ts',
      'app',
    ),
    [
      'json',
      { outputFile: `test-results/shared-seed/${runId}/playwright.json` },
    ],
  ],
  use: {
    baseURL: ISOLATED_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
  },
  projects: [
    {
      name: 'chromium',
      fullyParallel: true,
      use: { ...DESKTOP_DEVICE },
      testIgnore: [/auth/, /isolated/],
    },
    {
      name: 'mobile-chrome',
      fullyParallel: true,
      use: { ...MOBILE_DEVICE },
      testIgnore: [
        /auth/,
        /isolated/,
        // PC（lg以上）の表示だけを確かめるテストはスマホで流さない
        /\.desktop\.spec\.ts$/,
      ],
    },
    {
      name: 'chromium-auth',
      testDir: './e2e/auth',
      use: { ...DESKTOP_DEVICE, storageState: SHARED_SEED_STATE_FILE },
    },
    {
      name: 'mobile-chrome-auth',
      testDir: './e2e/auth',
      testIgnore: /\.desktop\.spec\.ts$/,
      use: { ...MOBILE_DEVICE, storageState: SHARED_SEED_STATE_FILE },
    },
  ].filter((value) => isNil(selected) || value.name === selected),
});
