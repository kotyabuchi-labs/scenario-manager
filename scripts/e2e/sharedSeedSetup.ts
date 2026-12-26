import { isNil } from 'ramda';

import {
  assertSharedSeedState,
  sharedSeedAdmin,
  sharedSeedContextFromEnvironment,
} from '../../e2e/fixtures/sharedSeedContext';
import { SHARED_SEED_WORKERS } from '../../e2e/fixtures/sharedSeedSchema';
import { ISOLATED_BASE_URL } from '../../e2e/isolatedRuntime';

import type { FullConfig } from '@playwright/test';

/** PlaywrightのglobalSetup入口。検査が通るまで共有 seed の test のbodyを実行しない。 */
export default async function sharedSeedSetup(config: FullConfig) {
  const local = sharedSeedContextFromEnvironment();
  if (isNil(local))
    throw new Error('pnpm test:e2e:shared-seed:local から実行してください。');
  const { connection, context } = local;
  if (
    process.env.SCENARIO_E2E_RUN_ID !== connection.manifest.runId ||
    process.env.SCENARIO_E2E_SHARED_SEED_PROJECT !== context.owner.project ||
    config.projects.length !== 1 ||
    config.projects[0]?.name !== context.owner.project ||
    config.projects[0]?.use.baseURL !== ISOLATED_BASE_URL ||
    config.workers !== SHARED_SEED_WORKERS[context.owner.project] ||
    config.projects[0]?.retries !== 0
  )
    throw new Error('共有 seed の実行条件と所有環境が一致しません。');
  assertSharedSeedState(connection.manifest.worktreeRoot, context);
  await sharedSeedAdmin(connection, context);
}
