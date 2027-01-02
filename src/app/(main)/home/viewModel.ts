import { isNil } from 'ramda';

import { withScenarioFavorites } from '../scenarios/adapter';
import {
  getHomeTodos,
  getNewScenarios,
  getRecentActivity,
  getSessionDatesForRange,
  getUpcomingSessions,
} from './adapter';
import { getHomeCalendarRange } from './date';

import { countCalendarDays } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';
import { getOwnProfile } from '@/lib/ownProfile';
import { formatSessionDateLong, getTokyoDate } from '@/lib/sessionSchedule';
import { ok } from '@/types/result';

import type { UserRow } from '@/db/helpers';
import type { UpcomingSession } from './interface';

const logger = getAppLogger(['app', 'home']);

const getNewScenariosWithFavorites = async (userId: UserRow['userId']) => {
  const scenarios = await getNewScenarios();
  if (!scenarios.success) return scenarios;

  return ok(await withScenarioFavorites(scenarios.data, userId));
};

/** 先頭の予定を、左の面のカウントダウン用に組み立てる。 */
export const getNextSessionView = (
  session:
    | Pick<UpcomingSession, 'gameSessionId' | 'sessionName' | 'schedule'>
    | undefined,
  today: string,
) => {
  if (!session?.schedule) return null;
  const { date, startTime } = session.schedule;
  const dateLabel = formatSessionDateLong(date);
  return {
    gameSessionId: session.gameSessionId,
    sessionName: session.sessionName,
    daysUntil: countCalendarDays(today, date),
    dateTime: startTime ? `${date}T${startTime}+09:00` : date,
    dateLabel: startTime ? `${dateLabel} ${startTime}〜` : dateLabel,
  };
};

/** ログイン状態を解決し、同じ JST の日付でホームのデータを取得する。 */
export const getHomeViewModel = async () => {
  const profile = await getOwnProfile();
  if (profile.status === 'unavailable') return { kind: 'unavailable' } as const;
  if (profile.status !== 'registered') return { kind: 'guest' } as const;

  const { userId, nickname } = profile.user;
  const today = getTokyoDate();
  const { startDate, endDateExclusive } = getHomeCalendarRange(today);
  const [todos, upcoming, scenarios, activity, calendar] = await Promise.all([
    getHomeTodos(userId),
    getUpcomingSessions(userId, today),
    getNewScenariosWithFavorites(userId),
    getRecentActivity(userId),
    getSessionDatesForRange(userId, startDate, endDateExclusive),
  ]);

  if (!todos.success) {
    logger.error`返事・提出待ちの取得に失敗しました ${todos.error}`;
  }
  if (!upcoming.success) {
    logger.error`予定されているセッションの取得に失敗しました ${upcoming.error}`;
  }
  if (!scenarios.success) {
    logger.error`新着おすすめシナリオの取得に失敗しました ${scenarios.error}`;
  }
  if (!activity.success) {
    logger.error`最近のアクティビティの取得に失敗しました ${activity.error}`;
  }
  if (!calendar.success) {
    logger.error`セッションカレンダーの取得に失敗しました ${calendar.error}`;
  }
  const upcomingSessions = upcoming.success ? upcoming.data : null;

  return {
    kind: 'dashboard' as const,
    data: {
      userName: nickname,
      today,
      todayLabel: formatSessionDateLong(today),
      todos: todos.success ? todos.data : null,
      upcoming: upcomingSessions,
      // 予定が無いこと（null）と、取得できなかったことを分ける
      nextSession: isNil(upcomingSessions)
        ? ('unavailable' as const)
        : getNextSessionView(upcomingSessions.sessions[0], today),
      scenarios: scenarios.success ? scenarios.data : null,
      activities: activity.success ? activity.data : null,
      calendarDates: calendar.success ? calendar.data : null,
    },
  };
};

export type HomeDashboardData = Extract<
  Awaited<ReturnType<typeof getHomeViewModel>>,
  { kind: 'dashboard' }
>['data'];
