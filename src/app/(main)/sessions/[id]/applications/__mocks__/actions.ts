import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const approveApplicationAction = fn<
  typeof Actions.approveApplicationAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const rejectApplicationAction = fn<
  typeof Actions.rejectApplicationAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const rejectAllApplicationsAction = fn<
  typeof Actions.rejectAllApplicationsAction
>(async () => {
  await waitForMockAction();
  return ok(4);
});
