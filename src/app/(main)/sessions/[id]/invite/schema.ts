import { z } from 'zod';

import { userSummarySchema } from '../../memberSearch/schema';
import { INVITE_USER_REQUIRED_MESSAGE } from './messages';

import { isValidUlid } from '@/lib/validateUlid';

/** 1回に招待できる人数の上限。DB の invite_to_session と同じ */
export const INVITE_MAX_USERS = 50;
const TOO_MANY_USERS_MESSAGE = `1回に招待できるのは${INVITE_MAX_USERS}人までです`;

/** 招待する利用者のバリデーションスキーマ */
export const inviteSchema = z.object({
  userIds: z
    .array(z.string().refine(isValidUlid, INVITE_USER_REQUIRED_MESSAGE))
    .min(1, INVITE_USER_REQUIRED_MESSAGE)
    .max(INVITE_MAX_USERS, TOO_MANY_USERS_MESSAGE),
});

export type InviteValues = z.infer<typeof inviteSchema>;

/** ダイアログの入力。検索し直しても選んだ人を表示できるように、名前と画像も持つ */
export const inviteFormSchema = z.object({
  users: z
    .array(userSummarySchema)
    .min(1, INVITE_USER_REQUIRED_MESSAGE)
    .max(INVITE_MAX_USERS, TOO_MANY_USERS_MESSAGE),
});

export type InviteFormValues = z.infer<typeof inviteFormSchema>;
