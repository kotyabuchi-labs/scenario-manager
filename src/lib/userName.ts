import { z } from 'zod';

/** ユーザーIDの規則（Discord のユーザー名の規則）。初回の登録とプロフィール設定で共通 */
export const userNameSchema = z
  .string()
  .min(2, 'ユーザーIDは2文字以上で入力してください')
  .max(32, 'ユーザーIDは32文字以内で入力してください')
  .regex(
    /^[a-zA-Z0-9_.]+$/,
    'ユーザーIDは英数字・アンダースコア・ドットのみ使用できます',
  );
