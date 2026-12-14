import { describe, expect, it, vi } from 'vitest';

import { withScenarioFavorites } from '../../scenarios/adapter';
import { mockNewScenarios } from '../_components/_mocks';
import {
  getDashboardUser,
  getHomeTodos,
  getNewScenarios,
  getRecentActivity,
  getSessionDatesForRange,
  getUpcomingSessions,
} from '../adapter';
import { getHomeViewModel, getNextSessionView } from '../viewModel';

import { getUpcomingSessionSchedule } from '@/lib/sessionSchedule';
import { err, ok } from '@/types/result';

const { getUser, logError } = vi.hoisted(() => ({
  getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'auth-id' } } }),
  logError: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: logError }) }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
  }),
}));
vi.mock('../adapter', () => ({
  getDashboardUser: vi.fn(),
  getHomeTodos: vi.fn(),
  getUpcomingSessions: vi.fn(),
  getRecentActivity: vi.fn(),
  getNewScenarios: vi.fn(),
  getSessionDatesForRange: vi.fn(),
}));
vi.mock('../../scenarios/adapter', () => ({
  withScenarioFavorites: vi.fn(),
}));

const session = {
  gameSessionId: 'session-1',
  sessionName: '定例卓',
  scheduleDate: '2026-12-01',
  scheduledAt: '2026-11-30T15:30:00',
};

describe('getNextSessionView', () => {
  it('日付だけの日程を、同日のJSTに当たる旧形式のUTC時刻で補う', () => {
    const schedule = getUpcomingSessionSchedule(
      session.scheduleDate,
      session.scheduledAt,
      [],
      '2026-11-30',
    );
    expect(getNextSessionView({ ...session, schedule }, '2026-11-30')).toEqual({
      gameSessionId: 'session-1',
      sessionName: '定例卓',
      daysUntil: 1,
      dateTime: '2026-12-01T00:30+09:00',
      dateLabel: '12月1日（火） 00:30〜',
    });
  });

  it('日程に含まれる開始時刻を候補時刻より優先する', () => {
    const schedule = getUpcomingSessionSchedule(
      '2026-12-01T19:00:00',
      session.scheduledAt,
      [],
      '2026-12-01',
    );
    expect(
      getNextSessionView({ ...session, schedule }, '2026-12-01'),
    ).toMatchObject({ daysUntil: 0, dateTime: '2026-12-01T19:00+09:00' });
  });

  it('候補時刻のJST日付が異なる場合は日付だけを返す', () => {
    const schedule = getUpcomingSessionSchedule(
      session.scheduleDate,
      '2026-11-30T13:00:00Z',
      [],
      '2026-11-30',
    );
    expect(
      getNextSessionView({ ...session, schedule }, '2026-12-02'),
    ).toMatchObject({
      daysUntil: -1,
      dateTime: '2026-12-01',
      dateLabel: '12月1日（火）',
    });
  });
});

describe('getHomeViewModel', () => {
  it('ゲストのときはタスクを取得しない', async () => {
    vi.mocked(getHomeTodos).mockClear();
    getUser.mockResolvedValueOnce({ data: { user: null } });

    expect(await getHomeViewModel()).toEqual({ kind: 'guest' });
    expect(getHomeTodos).not.toHaveBeenCalled();
  });

  it.each([
    'todos',
    'upcoming',
    'scenarios',
    'activities',
    'calendar',
  ] as const)('%s の失敗だけを区別してログに残す', async (section) => {
    logError.mockClear();
    const error = new Error('読み込みに失敗');
    const empty = { sessions: [], totalCount: 0, hasMore: false };
    const scenariosWithFavorites = mockNewScenarios.map((scenario) => ({
      ...scenario,
      isFavorite: scenario.scenarioId === 'scenario-new-2',
    }));
    vi.mocked(withScenarioFavorites).mockReset();
    vi.mocked(withScenarioFavorites).mockResolvedValue(scenariosWithFavorites);
    vi.mocked(getDashboardUser).mockResolvedValueOnce(
      ok({ nickname: 'テスト', image: null, userId: 'viewer' }),
    );
    vi.mocked(getHomeTodos).mockResolvedValueOnce(
      section === 'todos' ? err(error) : ok([]),
    );
    vi.mocked(getUpcomingSessions).mockResolvedValueOnce(
      section === 'upcoming' ? err(error) : ok(empty),
    );
    vi.mocked(getNewScenarios).mockResolvedValueOnce(
      section === 'scenarios' ? err(error) : ok(mockNewScenarios),
    );
    vi.mocked(getRecentActivity).mockResolvedValueOnce(
      section === 'activities' ? err(error) : ok([]),
    );
    vi.mocked(getSessionDatesForRange).mockResolvedValueOnce(
      section === 'calendar' ? err(error) : ok([]),
    );

    expect(await getHomeViewModel()).toMatchObject({
      kind: 'dashboard',
      data: {
        todos: section === 'todos' ? null : [],
        upcoming: section === 'upcoming' ? null : empty,
        scenarios: section === 'scenarios' ? null : scenariosWithFavorites,
        activities: section === 'activities' ? null : [],
        calendarDates: section === 'calendar' ? null : [],
      },
    });
    expect(getHomeTodos).toHaveBeenLastCalledWith('viewer');
    if (section !== 'scenarios') {
      expect(withScenarioFavorites).toHaveBeenCalledExactlyOnceWith(
        mockNewScenarios,
        'viewer',
      );
    } else {
      expect(withScenarioFavorites).not.toHaveBeenCalled();
    }
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(expect.any(Array), error);
  });
});
