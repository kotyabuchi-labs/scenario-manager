import { isNil } from 'ramda';

import { formatYearMonthJst } from './formatters';

const UNSCHEDULED_HEADING = '開催日未定';

/** 日本時間の YYYY-MM-DD を使い、各月と月内の項目を入力順にまとめる。 */
export const groupByJstMonth = <T>(
  items: readonly T[],
  getDate: (item: T) => string | null | undefined,
): { heading: string; items: T[] }[] => {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const date = getDate(item);
    const heading = isNil(date)
      ? UNSCHEDULED_HEADING
      : formatYearMonthJst(date);
    const group = groups.get(heading) ?? [];
    group.push(item);
    groups.set(heading, group);
  }

  return Array.from(groups, ([heading, items]) => ({ heading, items }));
};
