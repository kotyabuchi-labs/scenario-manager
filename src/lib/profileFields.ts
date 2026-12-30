import { z } from 'zod';

const USER_NAME_MIN_LENGTH = 2;
const USER_NAME_MAX_LENGTH = 32;
export const NICKNAME_MAX_LENGTH = 50;
export const PROFILE_TEXT_MAX_LENGTH = 500;

/** ユーザーIDの欄に添える、使える文字と長さの説明 */
export const USER_NAME_RULE = `英数字・アンダースコア・ドット、${USER_NAME_MIN_LENGTH}〜${USER_NAME_MAX_LENGTH}文字`;

export const USER_NAME_TAKEN_MESSAGE = 'このユーザーIDは既に使用されています';

/** ユーザーID。初回の登録とプロフィール設定で同じ規則にする。 */
export const userNameSchema = z
  .string()
  .min(
    USER_NAME_MIN_LENGTH,
    `ユーザーIDは${USER_NAME_MIN_LENGTH}文字以上で入力してください`,
  )
  .max(
    USER_NAME_MAX_LENGTH,
    `ユーザーIDは${USER_NAME_MAX_LENGTH}文字以内で入力してください`,
  )
  .regex(
    /^[a-zA-Z0-9_.]*$/,
    'ユーザーIDは英数字・アンダースコア・ドットのみ使用できます',
  );

export const nicknameSchema = z
  .string()
  .min(1, '表示名を入力してください')
  .max(
    NICKNAME_MAX_LENGTH,
    `表示名は${NICKNAME_MAX_LENGTH}文字以内で入力してください`,
  );

export const bioSchema = z
  .string()
  .max(
    PROFILE_TEXT_MAX_LENGTH,
    `自己紹介は${PROFILE_TEXT_MAX_LENGTH}文字以内で入力してください`,
  );
