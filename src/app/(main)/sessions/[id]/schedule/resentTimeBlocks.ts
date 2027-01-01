import { isNil } from 'ramda';

import {
  isSameTimeBlocks,
  sortTimeBlocksByStart,
} from '@/lib/availability/timeBlockUtils';

type SavedRow = { start_at: string; end_at: string };

/**
 * 応答が届かずに送り直された保存が競合で断られたときに、前に送ったものが済んでいて、
 * 保存済みの時間帯が送った時間帯と同じなら、その行を返す。違えば null
 */
export const findResentTimeBlocks = async <Row extends SavedRow>(
  reading: PromiseLike<{
    data: Row[] | null;
    error: { message: string } | null;
  }>,
  sent: readonly { startAt: string; endAt: string }[],
): Promise<Row[] | null> => {
  const { data, error } = await reading;
  if (!isNil(error)) throw new Error(error.message);
  const rows = data ?? [];
  const saved = rows.map(({ start_at, end_at }) => ({
    startAt: start_at,
    endAt: end_at,
  }));
  return isSameTimeBlocks(
    sortTimeBlocksByStart(saved),
    sortTimeBlocksByStart([...sent]),
  )
    ? rows
    : null;
};
