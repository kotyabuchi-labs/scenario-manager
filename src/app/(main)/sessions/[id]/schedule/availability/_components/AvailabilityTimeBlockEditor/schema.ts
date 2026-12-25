import { isValid } from 'date-fns';
import { z } from 'zod';

import { parseInputValue } from './dateTimeInput';

import { THIRTY_MINUTES_MINUTES } from '@/lib/availability/timeBlockUtils';

// 日本時間と UTC の差は1時間単位なので、分は端末のタイムゾーンによらず UTC で読む
const isOnGrid = (date: Date) =>
  date.getUTCMinutes() % THIRTY_MINUTES_MINUTES === 0;

export const timeBlockEditorSchema = z
  .object({ startAt: z.string(), endAt: z.string() })
  .superRefine((values, context) => {
    const { startAt, endAt } = values;
    const start = parseInputValue(startAt);
    const end = parseInputValue(endAt);
    let message: string | undefined;
    let field: keyof typeof values = 'endAt';
    if (!startAt || !endAt) {
      message = '開始・終了日時を入力してください';
      if (!startAt) field = 'startAt';
    } else if (!isValid(start) || !isValid(end)) {
      message = '日時形式が不正です';
      if (!isValid(start)) field = 'startAt';
    } else if (start >= end) {
      message = '終了日時は開始日時より後にしてください';
    } else if (!isOnGrid(start)) {
      message = '30分単位で指定してください';
      field = 'startAt';
    } else if (!isOnGrid(end)) {
      message = '30分単位で指定してください';
    }
    if (message) {
      context.addIssue({ code: 'custom', path: [field], message });
    }
  });

export type TimeBlockEditorValues = z.infer<typeof timeBlockEditorSchema>;
