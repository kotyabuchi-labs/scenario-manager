import { z } from 'zod';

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
