import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const confirmScheduleTimeBlocksAction = fn<
  typeof Actions.confirmScheduleTimeBlocksAction
>(async (sessionId, { timeBlocks }) => {
  await waitForMockAction();

  const timestamp = new Date().toISOString();
  const createdBy = ulid();
  return ok(
    timeBlocks.map((block, index) => ({
      ...block,
      gameScheduleTimeBlockId: ulid(),
      sessionId,
      blockOrder: index + 1,
      createdBy,
      createdAt: timestamp,
      updatedAt: timestamp,
    })),
  );
});

export const getScheduleRecommendationsAction = fn<
  typeof Actions.getScheduleRecommendationsAction
>(async () => {
  await waitForMockAction();
  return ok([]);
});
