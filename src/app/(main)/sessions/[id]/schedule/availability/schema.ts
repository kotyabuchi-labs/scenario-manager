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

export type SaveAvailabilityTimeBlocksValues = z.infer<
  typeof saveAvailabilityTimeBlocksSchema
>;
