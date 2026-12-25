import { z } from 'zod';

/** 一括拒否の理由の文字数の上限（notifications の CHECK 制約と同じ） */
export const BULK_REJECT_REASON_MAX_LENGTH = 200;

/** 一括拒否のバリデーションスキーマ */
export const bulkRejectSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(
      BULK_REJECT_REASON_MAX_LENGTH,
      `拒否の理由は${BULK_REJECT_REASON_MAX_LENGTH}文字以内で入力してください`,
    ),
});

/** 一括拒否フォームの値型 */
export type BulkRejectValues = z.infer<typeof bulkRejectSchema>;
