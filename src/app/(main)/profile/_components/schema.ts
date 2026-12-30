import { z } from 'zod';

import { bioSchema, nicknameSchema, userNameSchema } from '@/lib/profileFields';

/**
 * プロフィール編集フォームのバリデーションスキーマ
 */
export const profileFormSchema = z.object({
  userName: userNameSchema,
  nickname: nicknameSchema,
  bio: bioSchema,
});

// スキーマから型を導出（フォーム入力用）
export type ProfileFormValues = z.infer<typeof profileFormSchema>;

/** Discord DM通知を受け取るか。Server Action に渡る値を確かめるために使う。 */
export const discordDmEnabledSchema = z.boolean();

/** プロフィールを更新できなかったときの文。応答が返らないときは画面側でも使う。 */
export const PROFILE_SAVE_FAILED_MESSAGE = 'プロフィールを更新できませんでした';

/** Discord DM通知の設定を保存できなかったこと。利用者を確認できなかったときは、理由を続けて出す。 */
export const DISCORD_DM_SAVE_FAILED_SUMMARY =
  '通知の設定を保存できませんでした';

/** Discord DM通知の設定を保存できなかったときの文。応答が返らないときは画面側でも使う。 */
export const DISCORD_DM_SAVE_FAILED_MESSAGE = `${DISCORD_DM_SAVE_FAILED_SUMMARY}。もう一度お試しください`;
