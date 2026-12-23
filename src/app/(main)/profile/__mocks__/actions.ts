import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const updateProfile = fn<typeof Actions.updateProfile>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const updateDiscordDmPreference = fn<
  typeof Actions.updateDiscordDmPreference
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
