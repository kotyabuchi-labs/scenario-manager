import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { cocTemplate } from '@/app/(main)/settings/channel-templates/__mocks__/templates';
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

export const setTemplateSharedAction = fn<
  typeof Actions.setTemplateSharedAction
>(async (_templateId, isShared) => {
  await waitForMockAction();
  return ok({ shareId: isShared ? 'K7M2QX9R4TBN' : null });
});

export const previewSharedTemplateAction = fn<
  typeof Actions.previewSharedTemplateAction
>(async () => {
  await waitForMockAction();
  const { name, channels } = cocTemplate;
  return ok({ name, channels, ownerName: 'ミナ' });
});

export const importSharedTemplateAction = fn<
  typeof Actions.importSharedTemplateAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
