import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const answerDiscordDm = fn<typeof Actions.answerDiscordDm>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
