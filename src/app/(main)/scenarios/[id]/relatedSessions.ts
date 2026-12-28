import { isNil } from 'ramda';

import { parseJstInput } from '@/lib/dateTime';

import type { SessionWithKeeper } from './interface';

const RELATED_SESSION_LIMIT = 10;

const getStartKey = ({ schedule }: SessionWithKeeper): string => {
  if (isNil(schedule)) return '';
  if (isNil(schedule.startTime)) return schedule.date;
  return `${schedule.date}T${schedule.startTime}`;
};

/** 開催前・進行中のセッションに、現在以降の日程があるかを判定する。 */
export const isUpcomingSession = (
  session: SessionWithKeeper,
  now: Date,
): boolean => {
  const { schedule, sessionPhase } = session;
  if (
    isNil(schedule) ||
    sessionPhase === 'COMPLETED' ||
    sessionPhase === 'CANCELLED'
  ) {
    return false;
  }

  // 日付だけ決まっているセッションは、その日が終わるまで今後の日程に含める。
  const time = isNil(schedule.startTime)
    ? '23:59:59.999'
    : `${schedule.startTime}:00`;
  return parseJstInput(`${schedule.date}T${time}`) >= now;
};

/** 今後・日程未定の未完了・過去の順で、関連セッションを最大10件返す。 */
export const sortRelatedSessions = (
  sessions: readonly SessionWithKeeper[],
  now: Date,
): SessionWithKeeper[] => {
  return sessions
    .filter(({ sessionPhase }) => sessionPhase !== 'CANCELLED')
    .map((session) => {
      const start = getStartKey(session);
      const group = isUpcomingSession(session, now)
        ? 0
        : start === '' && session.sessionPhase !== 'COMPLETED'
          ? 1
          : 2;
      return { session, start, group };
    })
    .sort((a, b) => {
      if (a.group !== b.group) return a.group - b.group;
      return a.group === 2
        ? b.start.localeCompare(a.start)
        : a.start.localeCompare(b.start);
    })
    .slice(0, RELATED_SESSION_LIMIT)
    .map(({ session }) => session);
};

/** 今後の日程のうち、開始予定がいちばん近いセッションを返す。 */
export const pickNextSession = (
  sessions: readonly SessionWithKeeper[],
  now: Date,
): SessionWithKeeper | null => {
  let next: SessionWithKeeper | null = null;
  let nextStart = '';
  for (const session of sessions) {
    if (!isUpcomingSession(session, now)) continue;

    const start = getStartKey(session);
    if (isNil(next) || start < nextStart) {
      next = session;
      nextStart = start;
    }
  }
  return next;
};
