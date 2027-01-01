import { z } from 'zod';

import type { Enums } from '@/db/types';

const base64url = z.string().regex(/^[\w-]+$/u);

/** ブラウザがプッシュ通知の登録で返す、届け先と鍵。長さの上限は push_subscriptions の CHECK にそろえる。 */
export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .max(2048)
    .regex(/^https:\/\/[^\s/]+\/\S*$/u),
  keys: z.object({
    p256dh: base64url.max(200),
    auth: base64url.max(100),
  }),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export const PUSH_ENABLE_FAILED_MESSAGE =
  'プッシュ通知をオンにできませんでした';
export const PUSH_DISABLE_FAILED_MESSAGE =
  'プッシュ通知をオフにできませんでした';

type NotificationOptOutKind = Enums<'notification_opt_out_kind'>;

/** 本人が受け取るかを選べるプッシュ通知の種類。DB の種類を足したら、ここに無いと型で止まる */
const PUSH_KINDS = {
  PARTICIPATION: 'PARTICIPATION',
  APPLICATION: 'APPLICATION',
  SESSION_REQUEST: 'SESSION_REQUEST',
  DATE_DECISION: 'DATE_DECISION',
  SESSION_CHANGE: 'SESSION_CHANGE',
  VIDEO: 'VIDEO',
  FEEDBACK: 'FEEDBACK',
  SESSION_DAY_BEFORE: 'SESSION_DAY_BEFORE',
  SESSION_HOUR_BEFORE: 'SESSION_HOUR_BEFORE',
  SCHEDULE_NOT_SUBMITTED: 'SCHEDULE_NOT_SUBMITTED',
  DATE_NOT_CONFIRMED: 'DATE_NOT_CONFIRMED',
} as const satisfies { [Kind in NotificationOptOutKind]: Kind };

/** プッシュ通知の1つの種類を受け取るか。 */
export const pushKindSchema = z.object({
  kind: z.enum(PUSH_KINDS),
  enabled: z.boolean(),
});

export type PushKindInput = z.infer<typeof pushKindSchema>;
