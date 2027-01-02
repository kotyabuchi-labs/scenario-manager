import { defineConfig } from 'vitest/config';

import {
  escapeTestPathForGlob,
  getTestProjects,
} from './scripts/e2e/testClassification';

import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const projects = getTestProjects(root);

/**
 * unit と unit-dom は、本番のサーバー（UTC）と利用者・開発用の PC（日本時間）の両方で流す。
 * 時差の無い日時の読み違いは、片方の時刻だけでは結果が合ってしまい気づけない。
 * component は件数が多く時間がかかるので、本番のサーバーと同じ UTC だけで流す。
 */
const unitProject = (
  name: 'unit' | 'unit-dom',
  timeZone: 'UTC' | 'Asia/Tokyo',
) => ({
  extends: true as const,
  test: {
    name: timeZone === 'UTC' ? name : `${name} (${timeZone})`,
    include: projects[name].map(escapeTestPathForGlob),
    environment: name === 'unit' ? 'node' : 'jsdom',
    env: { TZ: timeZone },
    setupFiles: ['vitest.setup.ts'],
  },
});

// DBテストは専用configへ分離する。.envを自動読込しない。
export default defineConfig({
  root,
  // Vite の tsconfigPaths は、tsconfig の include に入らない .storybook の import をたどらない
  resolve: {
    alias: {
      '@/styled-system': `${root}styled-system`,
      '@storybook-mocks': `${root}.storybook/mocks`,
      '@': `${root}src`,
    },
  },
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    projects: [
      unitProject('unit', 'UTC'),
      unitProject('unit', 'Asia/Tokyo'),
      unitProject('unit-dom', 'UTC'),
      unitProject('unit-dom', 'Asia/Tokyo'),
      {
        extends: true,
        test: {
          name: 'component',
          include: projects.component.map(escapeTestPathForGlob),
          environment: 'jsdom',
          env: { TZ: 'UTC' },
          setupFiles: ['vitest.setup.ts', '.storybook/vitest.setup.ts'],
        },
      },
    ],
  },
});
