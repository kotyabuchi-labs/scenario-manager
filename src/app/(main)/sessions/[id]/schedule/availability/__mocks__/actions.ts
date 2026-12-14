import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const saveAvailabilityTimeBlocksAction = fn<
  typeof Actions.saveAvailabilityTimeBlocksAction
>(async (sessionId, { timeBlocks }) => {
  await waitForMockAction();

  const timestamp = new Date().toISOString();
  const userId = ulid();
  return ok(
    timeBlocks.map((block) => ({
      ...block,
      availabilityTimeBlockId: ulid(),
      sessionId,
      userId,
      createdAt: timestamp,
      updatedAt: timestamp,
    })),
  );
});
