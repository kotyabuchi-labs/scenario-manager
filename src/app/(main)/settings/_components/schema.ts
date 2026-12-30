import { z } from 'zod';

/** Discord DM通知を受け取るか。Server Action に渡る値を確かめるために使う。 */
export const discordDmEnabledSchema = z.boolean();

/** Discord DM通知の設定を保存できなかったこと。利用者を確認できなかったときは、理由を続けて出す。 */
export const DISCORD_DM_SAVE_FAILED_SUMMARY =
  '通知の設定を保存できませんでした';

/** Discord DM通知の設定を保存できなかったときの文。応答が返らないときは画面側でも使う。 */
export const DISCORD_DM_SAVE_FAILED_MESSAGE = `${DISCORD_DM_SAVE_FAILED_SUMMARY}。もう一度お試しください`;
