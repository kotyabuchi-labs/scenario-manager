import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const checkUserNameAvailability = fn<
  typeof Actions.checkUserNameAvailability
>(async () => {
  await waitForMockAction();
  return ok(true);
});

export const registerUser = fn<typeof Actions.registerUser>(async () => {
  await waitForMockAction();
  return ok(ulid());
});

export const leaveSignup = fn<typeof Actions.leaveSignup>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
