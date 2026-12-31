import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const updateBasicInfoAction = fn<typeof Actions.updateBasicInfoAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const updateMemoAction = fn<typeof Actions.updateMemoAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const upsertLinkAction = fn<typeof Actions.upsertLinkAction>(
  async (sessionId, data) => {
    await waitForMockAction();

    const timestamp = new Date().toISOString();
    return ok({
      linkId: data.linkId ?? ulid(),
      sessionId,
      linkType: data.linkType,
      url: data.url,
      label: data.label ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  },
);

export const deleteLinkAction = fn<typeof Actions.deleteLinkAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const updateCharacterSheetAction = fn<
  typeof Actions.updateCharacterSheetAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const savePlayerSlotsAction = fn<typeof Actions.savePlayerSlotsAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const updateSessionChannelTemplateAction = fn<
  typeof Actions.updateSessionChannelTemplateAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const requestChannelDeletionAction = fn<
  typeof Actions.requestChannelDeletionAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const isDeletingChannelsAction = fn<
  typeof Actions.isDeletingChannelsAction
>(async () => {
  await waitForMockAction();
  return ok(true);
});

export const applyToSessionAction = fn<typeof Actions.applyToSessionAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const withdrawFromSessionAction = fn<
  typeof Actions.withdrawFromSessionAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const cancelApplicationAction = fn<
  typeof Actions.cancelApplicationAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const cancelSessionAction = fn<typeof Actions.cancelSessionAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const completeSessionAction = fn<typeof Actions.completeSessionAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const updateSessionPhaseAction = fn<
  typeof Actions.updateSessionPhaseAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const requestCharacterSheetsAction = fn<
  typeof Actions.requestCharacterSheetsAction
>(async () => {
  await waitForMockAction();
  return ok({ status: 'SENT' });
});

export const addParticipantAction = fn<typeof Actions.addParticipantAction>(
  async () => {
    await waitForMockAction();
    return ok(undefined);
  },
);

export const removeParticipantAction = fn<
  typeof Actions.removeParticipantAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

export const rescheduleSessionAction = fn<
  typeof Actions.rescheduleSessionAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
