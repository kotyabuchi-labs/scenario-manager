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

export const createReviewAction = fn<typeof Actions.createReviewAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const updateReviewAction = fn<typeof Actions.updateReviewAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const deleteReviewAction = fn<typeof Actions.deleteReviewAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const createVideoAction = fn<typeof Actions.createVideoAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const deleteVideoAction = fn<typeof Actions.deleteVideoAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);
