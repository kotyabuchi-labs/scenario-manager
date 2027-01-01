import { z } from 'zod';

import { extractValues, FeedbackPriorities, FeedbackStatuses } from '@/db/enum';

import type { Enums } from '@/db/types';

export const commentFormSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'コメントを入力してください')
    .max(1000, 'コメントは1000文字以内です'),
});

export type CommentFormValues = z.infer<typeof commentFormSchema>;

export const ADMIN_NOTE_MAX_LENGTH = 2000;

export const feedbackStatusSchema = z.enum(
  extractValues(FeedbackStatuses),
) satisfies z.ZodType<Enums<'feedback_status'>>;

export const feedbackPrioritySchema = z
  .enum(extractValues(FeedbackPriorities))
  .nullable() satisfies z.ZodType<Enums<'feedback_priority'> | null>;

export const adminSectionSchema = z.object({
  status: feedbackStatusSchema,
  priority: feedbackPrioritySchema,
  adminNote: z
    .string()
    .max(ADMIN_NOTE_MAX_LENGTH, '運営メモは2000文字以内です'),
});

export type AdminSectionFormValues = z.infer<typeof adminSectionSchema>;

// 長さを変えるときは、DB の CHECK（feedback_deletions_reason_check）も同じ値にする
export const DELETION_REASON_MAX_LENGTH = 500;

export const deletionReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, '削除の理由を入力してください')
    .max(
      DELETION_REASON_MAX_LENGTH,
      `削除の理由は${DELETION_REASON_MAX_LENGTH}文字以内です`,
    ),
});

export type DeletionReasonFormValues = z.infer<typeof deletionReasonSchema>;
