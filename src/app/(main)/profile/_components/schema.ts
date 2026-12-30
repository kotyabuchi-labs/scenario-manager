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

/** プロフィールを更新できなかったときの文。応答が返らないときは画面側でも使う。 */
export const PROFILE_SAVE_FAILED_MESSAGE = 'プロフィールを更新できませんでした';
