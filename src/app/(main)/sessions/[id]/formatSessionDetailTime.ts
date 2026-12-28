import { isNil } from 'ramda';

import { countCalendarDays } from '@/lib/dateTime';
import { formatSessionTime } from '@/lib/sessionSchedule';

import type { SessionScheduleRow } from '@/lib/sessionSchedule';

/** 開催日が併記される詳細では、当日最後の時刻を24:00と表す。 */
export const formatSessionDetailTime = (schedule: SessionScheduleRow) => {
  const { date, endDate, endTime } = schedule;
  if (
    endTime === '00:00' &&
    !isNil(endDate) &&
    countCalendarDays(date, endDate) === 1
  ) {
    return formatSessionTime({ ...schedule, endTime: '24:00', endDate: null });
  }
  return formatSessionTime(schedule);
};
