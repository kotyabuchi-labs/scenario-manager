import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { withdrawalSessions } from '@/app/(main)/settings/__mocks__/withdrawalSessions';
import { ok } from '@/types/result';

import type * as Actions from '../withdrawalActions';

export const loadWithdrawalSessions = fn<typeof Actions.loadWithdrawalSessions>(
  async () => {
    await waitForMockAction();
    return ok(withdrawalSessions);
  },
);

export const withdraw = fn<typeof Actions.withdraw>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
