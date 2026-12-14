import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const toggleVoteAction = fn<typeof Actions.toggleVoteAction>(
  async () => {
    await waitForMockAction();
    return ok({ hasVoted: true });
  },
);

export const createCommentAction = fn<typeof Actions.createCommentAction>(
  async () => {
    await waitForMockAction();
    return ok({ commentId: ulid() });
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

export const checkRateLimitAction = fn<typeof Actions.checkRateLimitAction>(
  async () => {
    await waitForMockAction();
    return ok({ isLimited: false, remaining: 999 });
  },
);
