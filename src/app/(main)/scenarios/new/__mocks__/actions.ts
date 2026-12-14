import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const createScenarioAction = fn<typeof Actions.createScenarioAction>(
  async () => {
    await waitForMockAction();
    return ok({ scenarioId: ulid() });
  },
);
