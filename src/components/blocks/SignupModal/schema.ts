import { z } from 'zod';

import {
  bioSchema,
  nicknameSchema,
  PROFILE_TEXT_MAX_LENGTH,
  userNameSchema,
} from '@/lib/profileFields';

export const REGISTRATION_FAILED_MESSAGE = 'ユーザー登録を完了できませんでした';
export const LEAVE_SIGNUP_FAILED_MESSAGE = 'ログイン方法を選び直せませんでした';

export const signupFormSchema = z.object({
  userName: userNameSchema,
  nickname: nicknameSchema,
});

export const signupStep2Schema = z.object({
  bio: bioSchema.optional().default(''),
  favoriteScenarios: z
    .string()
    .max(
      PROFILE_TEXT_MAX_LENGTH,
      `${PROFILE_TEXT_MAX_LENGTH}文字以内で入力してください`,
    )
    .optional()
    .default(''),
});

/** 登録の最終手順で送る値。DM 通知の回答は既定値で補わず、本人の選択を必ず受け取る。 */
export const registerUserSchema = signupFormSchema
  .extend(signupStep2Schema.shape)
  .extend({
    discordDmEnabled: z.boolean('DM通知を受け取るかどうかを選んでください'),
  });

export type SignupFormValues = z.infer<typeof signupFormSchema>;
export type SignupStep2Input = z.input<typeof signupStep2Schema>;
export type SignupStep2Values = z.infer<typeof signupStep2Schema>;
export type RegisterUserInput = z.input<typeof registerUserSchema>;
