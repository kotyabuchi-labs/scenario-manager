import { z } from 'zod';

import { hasNoOverlap, timeBlockSchema } from '../timeBlockSchema';

export const confirmScheduleTimeBlocksSchema = z.object({
  timeBlocks: z
    .array(timeBlockSchema)
    .min(1, '最低1つの日程を選択してください')
    .max(20, '確定日程は20件以内にしてください')
    .refine(hasNoOverlap, { message: '確定日程同士が重複しています' }),
});

export type ConfirmScheduleTimeBlocksValues = z.infer<
  typeof confirmScheduleTimeBlocksSchema
>;
