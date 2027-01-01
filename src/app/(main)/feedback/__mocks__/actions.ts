import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const setVoteAction = fn<typeof Actions.setVoteAction>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const createCommentAction = fn<typeof Actions.createCommentAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const updateStatusAction = fn<typeof Actions.updateStatusAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const deleteFeedbackAction = fn<typeof Actions.deleteFeedbackAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const deleteFeedbackAsModeratorAction = fn<
  typeof Actions.deleteFeedbackAsModeratorAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
