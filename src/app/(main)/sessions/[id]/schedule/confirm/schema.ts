import { z } from 'zod';

import { lastSavedAtSchema } from '../scheduleConflict';
import { hasNoOverlap, timeBlockSchema } from '../timeBlockSchema';

export const confirmScheduleTimeBlocksSchema = z.object({
  timeBlocks: z
    .array(timeBlockSchema)
    .min(1, '最低1つの日程を選択してください')
    .max(20, '確定日程は20件以内にしてください')
    .refine(hasNoOverlap, { message: '確定日程同士が重複しています' }),
  lastSavedAt: lastSavedAtSchema,
});

/** ログインし直したあとに、確定の画面へ戻す日程と、選んだときに見ていた確定日程の版 */
export const parseConfirmScheduleDraft = (value: unknown) =>
  confirmScheduleTimeBlocksSchema.safeParse(value).data;

export type ConfirmScheduleTimeBlocksValues = z.infer<
  typeof confirmScheduleTimeBlocksSchema
>;
