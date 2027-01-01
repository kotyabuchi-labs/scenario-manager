import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../pushActions';

export const enablePush = fn<typeof Actions.enablePush>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const disablePush = fn<typeof Actions.disablePush>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const updatePushKind = fn<typeof Actions.updatePushKind>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
