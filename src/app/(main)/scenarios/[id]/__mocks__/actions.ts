import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const setFavoriteForCurrentUserAction = fn<
  typeof Actions.setFavoriteForCurrentUserAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const togglePlayedForCurrentUserAction = fn<
  typeof Actions.togglePlayedForCurrentUserAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
