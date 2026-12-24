import { z } from 'zod';

export const SIGNUP_DETAILS_MAX_LENGTH = 500;

export const signupFormSchema = z.object({
  userName: z
    .string()
    .min(1, 'ユーザーIDを入力してください')
    .min(3, 'ユーザーIDは3文字以上で入力してください')
    .max(20, 'ユーザーIDは20文字以内で入力してください')
    .regex(
      /^[a-zA-Z0-9_]+$/,
      'ユーザーIDは英数字とアンダースコアのみ使用できます',
    ),
  nickname: z
    .string()
    .min(1, '表示名を入力してください')
    .max(50, '表示名は50文字以内で入力してください'),
});

export const signupStep2Schema = z.object({
  bio: z
    .string()
    .max(
      SIGNUP_DETAILS_MAX_LENGTH,
      `自己紹介は${SIGNUP_DETAILS_MAX_LENGTH}文字以内で入力してください`,
    )
    .optional()
    .default(''),
  favoriteScenarios: z
    .string()
    .max(
      SIGNUP_DETAILS_MAX_LENGTH,
      `${SIGNUP_DETAILS_MAX_LENGTH}文字以内で入力してください`,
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
