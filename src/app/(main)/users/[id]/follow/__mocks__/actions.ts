import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const setFollowAction = fn<typeof Actions.setFollowAction>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const removeFollowerAction = fn<typeof Actions.removeFollowerAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);
