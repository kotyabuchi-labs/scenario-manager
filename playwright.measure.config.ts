import { defineConfig } from '@playwright/test';

import isolated from './playwright.isolated.config';

// 計測だけに使う一時の設定（develop には入れない）
const { MEASURE_TRACE, MEASURE_WORKERS, MEASURE_FILES, MEASURE_OUT } =
  process.env;
const { reporter: _reporter, ...base } = isolated;

export default defineConfig({
  ...base,
  testMatch: (MEASURE_FILES ?? '').split(',').map((f) => `**/${f}`),
  workers: Number(MEASURE_WORKERS ?? 2),
  outputDir: `test-results/measure/${MEASURE_OUT}-artifacts`,
  reporter: [['./measure/reporter.ts']],
  use: {
    ...base.use,
    trace: MEASURE_TRACE === 'off' ? 'off' : 'retain-on-failure',
  },
});
