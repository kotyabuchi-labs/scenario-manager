import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { mockUserSummaries } from '@/app/(main)/sessions/memberSearch/__mocks__/userSummaries';
import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const inviteToSessionAction = fn<typeof Actions.inviteToSessionAction>(
  async (_sessionId, { userIds }) => {
    await waitForMockAction();
    return ok(userIds.length);
  },
);

export const getInviteCandidatesAction = fn<
  typeof Actions.getInviteCandidatesAction
>(async () => {
  await waitForMockAction();
  return ok({ following: mockUserSummaries, invitedUserIds: [] });
});
