import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const updateSessionRecapAction = fn<
  typeof Actions.updateSessionRecapAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
