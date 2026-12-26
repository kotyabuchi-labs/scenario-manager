import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { isNil } from 'ramda';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { scenarioFixtures } from '@/app/(main)/sessions/new/_components/ScenarioSelectSection/fixtures';
import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const createSessionAction = fn<typeof Actions.createSessionAction>(
  async () => {
    await waitForMockAction();
    return ok({ gameSessionId: ulid() });
  },
);

export const searchScenariosForSessionAction = fn<
  typeof Actions.searchScenariosForSessionAction
>(async ({ scenarioName }) => {
  await waitForMockAction();
  if (isNil(scenarioName) || scenarioName === '') return ok(scenarioFixtures);
  return ok(scenarioFixtures.filter((s) => s.name.includes(scenarioName)));
});
