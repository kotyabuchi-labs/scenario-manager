import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const markNotificationReadAction = fn<
  typeof Actions.markNotificationReadAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const markAllNotificationsReadAction = fn<
  typeof Actions.markAllNotificationsReadAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
