import { describe, expect, it, vi } from 'vitest';

import { withScenarioFavorites } from '../../scenarios/adapter';
import { mockNewScenarios } from '../_components/_mocks';
import {
  getHomeTodos,
  getNewScenarios,
  getRecentActivity,
  getSessionDatesForRange,
  getUpcomingSessions,
} from '../adapter';
import { getHomeViewModel, getNextSessionView } from '../viewModel';

import { getCurrentUser } from '@/db/currentUser';
import { getUpcomingSessionSchedule } from '@/lib/sessionSchedule';
import { err, ok } from '@/types/result';

import type { UserRow } from '@/db/helpers';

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
  getHomeTodos: vi.fn(),
  getUpcomingSessions: vi.fn(),
  getRecentActivity: vi.fn(),
  getNewScenarios: vi.fn(),
  getSessionDatesForRange: vi.fn(),
}));
vi.mock('@/db/currentUser');
vi.mock('../../scenarios/adapter', () => ({
  withScenarioFavorites: vi.fn(),
}));

const session = { gameSessionId: 'session-1', sessionName: '定例卓' };

describe('getNextSessionView', () => {
  it('確定枠の開始を、JSTの日付と時刻で表示する', () => {
    const schedule = getUpcomingSessionSchedule(
      null,
      [{ startAt: '2026-11-30T15:30:00Z', endAt: '2026-11-30T18:00:00Z' }],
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

  it('確定枠を読めないときは、日程の要約の開始時刻を使う', () => {
    const schedule = getUpcomingSessionSchedule(
      '2026-12-01T10:00:00+00:00',
      [],
      '2026-12-01',
    );
    expect(
      getNextSessionView({ ...session, schedule }, '2026-12-01'),
    ).toMatchObject({ daysUntil: 0, dateTime: '2026-12-01T19:00+09:00' });
  });

  it('開始時刻の無い日程は日付だけを返す', () => {
    const schedule = getUpcomingSessionSchedule('2026-12-01', [], '2026-11-30');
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
    vi.mocked(getCurrentUser).mockResolvedValueOnce(
      ok({ nickname: 'テスト', userId: 'viewer' } as UserRow),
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
        nextSession: section === 'upcoming' ? 'unavailable' : null,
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
