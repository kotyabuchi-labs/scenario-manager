import { z } from 'zod';

import { userSummarySchema } from '../memberSearch/schema';
import {
  addParticipantSchema,
  cancelSessionSchema,
  characterSheetSchema,
  completeSessionSchema,
  participationRequestSchema,
  removeParticipantSchema,
  rescheduleSchema,
  sessionBasicInfoSchema,
  sessionLinkSchema,
  sessionMemoSchema,
  withdrawSchema,
} from './schema';

/** ログインし直したあとに、セッション詳細のフォームへ戻す入力（requirements-common-login-expired.md）。 */
const basicInfoDraftSchema = z.object({
  values: sessionBasicInfoSchema,
  /** 選んだシナリオは、ID だけでは表示できないので名前も残す */
  scenarioName: z.string(),
  /** 編集を始めたときの版。戻したときに、ほかの変更が入ったかを見分ける */
  updatedAt: z.string(),
});

export type BasicInfoDraft = z.infer<typeof basicInfoDraftSchema>;

export const parseBasicInfoDraft = (value: unknown) =>
  basicInfoDraftSchema.safeParse(value).data;

export const parseMemoDraft = (value: unknown) =>
  sessionMemoSchema.safeParse(value).data;

export const parseLinkDraft = (value: unknown) =>
  sessionLinkSchema.safeParse(value).data;

export const parseCharacterSheetDraft = (value: unknown) =>
  characterSheetSchema.safeParse(value).data;

/** 参加申請は、募集の詳細とセッションの詳細のどちらで送っても、どちらを開いても戻す */
export const applicationDraftName = (sessionId: string) =>
  `session-application:${sessionId}`;

export const parseParticipationDraft = (value: unknown) =>
  participationRequestSchema.safeParse(value).data;

export const parseWithdrawDraft = (value: unknown) =>
  withdrawSchema.safeParse(value).data;

/** 外す人が分かるよう、名前と、外すと何が起きるかも残す */
const removeParticipantDraftSchema = removeParticipantSchema.extend({
  target: z.object({
    userId: z.string(),
    name: z.string(),
    isLastKeeper: z.boolean(),
    isCreator: z.boolean(),
  }),
});

export type RemoveParticipantDraft = z.infer<
  typeof removeParticipantDraftSchema
>;

export const parseRemoveParticipantDraft = (value: unknown) =>
  removeParticipantDraftSchema.safeParse(value).data;

const addParticipantDraftSchema = addParticipantSchema.extend({
  user: userSummarySchema,
});

export const parseAddParticipantDraft = (value: unknown) =>
  addParticipantDraftSchema.safeParse(value).data;

export const parseCancelSessionDraft = (value: unknown) =>
  cancelSessionSchema.safeParse(value).data;

export const parseRescheduleDraft = (value: unknown) =>
  rescheduleSchema.safeParse(value).data;

export const parseCompleteSessionDraft = (value: unknown) =>
  completeSessionSchema.safeParse(value).data;
