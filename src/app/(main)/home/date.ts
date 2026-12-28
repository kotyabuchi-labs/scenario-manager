import { parseCalendarDate } from '@/lib/dateTime';

/** カレンダーに渡す当月と前後 1 か月の範囲を返す。 */
export const getHomeCalendarRange = (today: string) => {
  const date = parseCalendarDate(today);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  return {
    startDate: new Date(Date.UTC(year, month - 1, 1))
      .toISOString()
      .slice(0, 10),
    endDateExclusive: new Date(Date.UTC(year, month + 2, 1))
      .toISOString()
      .slice(0, 10),
  };
};
