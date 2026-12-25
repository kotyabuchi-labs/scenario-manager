import { z } from 'zod';

import { lastSavedAtSchema } from '../scheduleConflict';
import { hasNoOverlap, timeBlockSchema } from '../timeBlockSchema';

export const saveAvailabilityTimeBlocksSchema = z.object({
  timeBlocks: z
    .array(timeBlockSchema)
    .max(100, 'スケジュールは100件以内にしてください')
    .refine(hasNoOverlap, { message: 'スケジュール同士が重複しています' }),
  lastSavedAt: lastSavedAtSchema,
});

/** ログインし直したあとに、提出の画面へ戻す時間帯と、見ていた最後の保存日時 */
export const parseAvailabilityDraft = (value: unknown) =>
  saveAvailabilityTimeBlocksSchema.safeParse(value).data;

export type SaveAvailabilityTimeBlocksValues = z.infer<
  typeof saveAvailabilityTimeBlocksSchema
>;
