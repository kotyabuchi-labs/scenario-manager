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
export const PROFILE_SAVE_FAILED_MESSAGE = 'プロフィールの更新に失敗しました';

/** Discord DM通知の設定を保存できなかったときの文。応答が返らないときは画面側でも使う。 */
export const DISCORD_DM_SAVE_FAILED_MESSAGE =
  '通知の設定を保存できませんでした。もう一度お試しください';
