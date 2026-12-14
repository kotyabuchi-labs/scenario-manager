import { z } from 'zod';

import { hasThirtyMinuteBoundary } from '@/lib/availability/timeBlockUtils';

export const timeBlockEditorSchema = z
  .object({ startAt: z.string(), endAt: z.string() })
  .superRefine((values, context) => {
    const { startAt, endAt } = values;
    const start = new Date(startAt).getTime();
    const end = new Date(endAt).getTime();
    let message: string | undefined;
    let field: keyof typeof values = 'endAt';
    if (!startAt || !endAt) {
      message = '開始・終了日時を入力してください';
      if (!startAt) field = 'startAt';
    } else if (!Number.isFinite(start) || !Number.isFinite(end)) {
      message = '日時形式が不正です';
      if (!Number.isFinite(start)) field = 'startAt';
    } else if (start >= end) {
      message = '終了日時は開始日時より後にしてください';
    } else if (!hasThirtyMinuteBoundary(startAt)) {
      message = '30分単位で指定してください';
      field = 'startAt';
    } else if (!hasThirtyMinuteBoundary(endAt)) {
      message = '30分単位で指定してください';
    }
    if (message) {
      context.addIssue({ code: 'custom', path: [field], message });
    }
  });

export type TimeBlockEditorValues = z.infer<typeof timeBlockEditorSchema>;
