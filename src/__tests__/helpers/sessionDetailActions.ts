import { vi } from 'vitest';

/** セッション詳細の Server Action の代わり。戻り値はテストごとに決める。 */
export const addParticipantAction = vi.fn();
export const applyToSessionAction = vi.fn();
export const cancelApplicationAction = vi.fn();
export const cancelSessionAction = vi.fn();
export const completeSessionAction = vi.fn();
export const deleteLinkAction = vi.fn();
export const getChannelProgressAction = vi.fn();
export const listChannelGuildsAction = vi.fn();
export const checkBotPermissionsAction = vi.fn();
export const findMissingMembersAction = vi.fn();
export const createSessionChannelsAction = vi.fn();
export const removeParticipantAction = vi.fn();
export const requestChannelDeletionAction = vi.fn();
export const requestCharacterSheetsAction = vi.fn();
export const rescheduleSessionAction = vi.fn();
export const updateBasicInfoAction = vi.fn();
export const updateCharacterSheetAction = vi.fn();
export const updateMemoAction = vi.fn();
export const updateSessionChannelTemplateAction = vi.fn();
export const updateSessionPhaseAction = vi.fn();
export const upsertLinkAction = vi.fn();
export const withdrawFromSessionAction = vi.fn();
