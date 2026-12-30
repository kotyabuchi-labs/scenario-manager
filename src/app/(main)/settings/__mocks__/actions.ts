import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const updateDiscordDmPreference = fn<
  typeof Actions.updateDiscordDmPreference
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const updateDiscordDmKind = fn<typeof Actions.updateDiscordDmKind>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);
