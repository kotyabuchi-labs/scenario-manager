import { z } from 'zod';

import type { Enums } from '@/db/types';

/** 本人が受け取るかを選べる Discord DM通知の種類 */
const DISCORD_DM_KINDS = [
  'SESSION_DAY_BEFORE',
  'SESSION_HOUR_BEFORE',
  'SCHEDULE_NOT_SUBMITTED',
  'DATE_NOT_CONFIRMED',
] as const satisfies readonly Enums<'notification_opt_out_kind'>[];

/** Discord DM通知を受け取るか。Server Action に渡る値を確かめるために使う。 */
export const discordDmEnabledSchema = z.boolean();

/** Discord DM通知の1つの種類を受け取るか。 */
export const discordDmKindSchema = z.object({
  kind: z.enum(DISCORD_DM_KINDS),
  enabled: discordDmEnabledSchema,
});

export type DiscordDmKindInput = z.infer<typeof discordDmKindSchema>;
export type DiscordDmKind = DiscordDmKindInput['kind'];

/** Discord DM通知の設定を保存できなかったこと。利用者を確認できなかったときは、理由を続けて出す。 */
export const DISCORD_DM_SAVE_FAILED_SUMMARY =
  '通知の設定を保存できませんでした';

/** Discord DM通知の設定を保存できなかったときの文 */
export const DISCORD_DM_SAVE_FAILED_MESSAGE = `${DISCORD_DM_SAVE_FAILED_SUMMARY}。もう一度お試しください`;
