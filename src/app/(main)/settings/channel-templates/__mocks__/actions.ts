import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const saveChannelTemplateAction = fn<
  typeof Actions.saveChannelTemplateAction
>(async () => {
  await waitForMockAction();
  return ok({ updatedAt: '2026-12-28T03:00:00+00:00' });
});

export const deleteChannelTemplateAction = fn<
  typeof Actions.deleteChannelTemplateAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
