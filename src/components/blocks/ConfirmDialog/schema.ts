import { isNil } from 'ramda';
import { z } from 'zod';

/**
 * 確認の入力欄のスキーマ。confirmText を渡したときだけ、入力が一致することを求める。
 * 一致は前後の空白を除いて比べる（入力と confirmText の両方）。
 */
export const createConfirmDialogSchema = (confirmText?: string) =>
  z.object({
    typed: z
      .string()
      .trim()
      .refine(
        (typed) => isNil(confirmText) || typed === confirmText.trim(),
        '確認の言葉が一致しません。',
      ),
  });

export type ConfirmDialogFormValues = z.infer<
  ReturnType<typeof createConfirmDialogSchema>
>;
