import { z } from 'zod';

import { ORGANIZER_MESSAGE_MAX_LENGTH } from '../schema';

/** 一括拒否の理由の文字数の上限（notifications の CHECK 制約と同じ） */

/** 一括拒否のバリデーションスキーマ */
export const bulkRejectSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(
      ORGANIZER_MESSAGE_MAX_LENGTH,
      `拒否の理由は${ORGANIZER_MESSAGE_MAX_LENGTH}文字以内で入力してください`,
    ),
});

/** ログインし直したあとに、一括拒否の確認へ戻す理由 */
export const parseBulkRejectDraft = (value: unknown) =>
  bulkRejectSchema.safeParse(value).data;

/** 一括拒否フォームの値型 */
export type BulkRejectValues = z.infer<typeof bulkRejectSchema>;
