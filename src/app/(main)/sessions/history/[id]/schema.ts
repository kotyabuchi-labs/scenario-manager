import { z } from 'zod';

export const SESSION_RECAP_MAX_LENGTH = { result: 30, body: 2000 } as const;

/** 終わったセッションの結果と振り返り。どちらも空のままでもよい */
export const sessionRecapSchema = z.object({
  result: z
    .string()
    .trim()
    .max(
      SESSION_RECAP_MAX_LENGTH.result,
      `結果は${SESSION_RECAP_MAX_LENGTH.result}文字以内で入力してください`,
    ),
  body: z
    .string()
    .trim()
    .max(
      SESSION_RECAP_MAX_LENGTH.body,
      `振り返りは${SESSION_RECAP_MAX_LENGTH.body}文字以内で入力してください`,
    ),
});

export type SessionRecapValues = z.infer<typeof sessionRecapSchema>;

/** ログインし直したあとに戻す入力 */
export const parseSessionRecapDraft = (value: unknown) =>
  sessionRecapSchema.safeParse(value).data;

/** 結果も振り返りも書かれていないか */
export const isEmptyRecap = ({ result, body }: SessionRecapValues) =>
  result === '' && body === '';
