import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const updateScenarioAction = fn<typeof Actions.updateScenarioAction>(
  async (scenarioId) => {
    await waitForMockAction();
    return ok({ scenarioId });
  },
);
