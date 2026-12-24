import { z } from 'zod';

/**
 * ユーザーID（userName）のバリデーション
 * - 3〜30文字
 * - 英数字とアンダースコアのみ
 */
const userNameSchema = z
  .string()
  .min(3, 'ユーザーIDは3文字以上で入力してください')
  .max(30, 'ユーザーIDは30文字以内で入力してください')
  .regex(
    /^[a-zA-Z0-9_]+$/,
    'ユーザーIDは英数字とアンダースコアのみ使用できます',
  );

/**
 * プロフィール編集フォームのバリデーションスキーマ
 */
export const profileFormSchema = z.object({
  userName: userNameSchema,
  nickname: z
    .string()
    .min(1, '表示名を入力してください')
    .max(50, '表示名は50文字以内で入力してください'),
  bio: z.string().max(500, '自己紹介は500文字以内で入力してください'),
});

// スキーマから型を導出（フォーム入力用）
export type ProfileFormValues = z.infer<typeof profileFormSchema>;

/** Discord DM通知を受け取るか。Server Action に渡る値を確かめるために使う。 */
export const discordDmEnabledSchema = z.boolean();

/** Discord DM通知の設定を保存できなかったときの文。応答が返らないときは画面側でも使う。 */
export const DISCORD_DM_SAVE_FAILED_MESSAGE =
  '通知の設定を保存できませんでした。もう一度お試しください';
