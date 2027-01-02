import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

// Storybook は元の actions.ts の位置で読むので、相対パスでは見つからない
import { mockChannelGuilds } from '@/app/(main)/sessions/[id]/__mocks__/channelTemplateMocks';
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
  async () => {
    await waitForMockAction();
    return ok(undefined);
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

export const getChannelProgressAction = fn<
  typeof Actions.getChannelProgressAction
>(async () => {
  await waitForMockAction();
  return ok('deleting');
});

export const listChannelGuildsAction = fn<
  typeof Actions.listChannelGuildsAction
>(async () => {
  await waitForMockAction();
  return ok(mockChannelGuilds);
});

/** 足りない権限は無い */
export const checkBotPermissionsAction = fn<
  typeof Actions.checkBotPermissionsAction
>(async () => {
  await waitForMockAction();
  return ok({ missing: [], botInvite: mockChannelGuilds.botInvite });
});

/** 全員が入れる */
export const findMissingMembersAction = fn<
  typeof Actions.findMissingMembersAction
>(async () => {
  await waitForMockAction();
  return ok({ notInGuild: [], notLinked: [] });
});

export const createSessionChannelsAction = fn<
  typeof Actions.createSessionChannelsAction
>(async () => {
  await waitForMockAction();
  return ok(undefined);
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
