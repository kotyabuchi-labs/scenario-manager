import { isNil } from 'ramda';
import { z } from 'zod';

import {
  hasThirtyMinuteBoundary,
  isOverlappingTimeBlock,
  sortTimeBlocksByStart,
} from '@/lib/availability/timeBlockUtils';
import { parseTimestamp } from '@/lib/dateTime';

const timeBlockObjectSchema = z.object({
  startAt: z.string().datetime({ offset: true, message: '開始日時が不正です' }),
  endAt: z.string().datetime({ offset: true, message: '終了日時が不正です' }),
});

type TimeBlock = z.infer<typeof timeBlockObjectSchema>;

/** スケジュールの提出と日程の確定で送る、1つの時間帯。 */
export const timeBlockSchema = timeBlockObjectSchema.check(
  z.refine<TimeBlock>(
    ({ startAt, endAt }) => parseTimestamp(startAt) < parseTimestamp(endAt),
    {
      message: '開始日時は終了日時より前である必要があります',
      path: ['endAt'],
    },
  ),
  z.refine<TimeBlock>(
    ({ startAt, endAt }) =>
      hasThirtyMinuteBoundary(startAt) && hasThirtyMinuteBoundary(endAt),
    { message: '日時は30分単位で指定してください' },
  ),
);

/** 時間が重なる組が無いか。終わりと始まりが接するだけなら重なりとしない。 */
export const hasNoOverlap = (timeBlocks: TimeBlock[]): boolean => {
  const sorted = sortTimeBlocksByStart(timeBlocks);
  return sorted.every((current, index) => {
    const next = sorted[index + 1];
    return isNil(next) || !isOverlappingTimeBlock(current, next);
  });
};
