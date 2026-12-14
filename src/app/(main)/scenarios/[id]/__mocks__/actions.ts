import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import type * as Actions from '../actions';

export const setFavoriteForCurrentUserAction = fn<
  typeof Actions.setFavoriteForCurrentUserAction
>(async () => {
  await waitForMockAction();
});

export const togglePlayedForCurrentUserAction = fn<
  typeof Actions.togglePlayedForCurrentUserAction
>(async () => {
  await waitForMockAction();
});
