import {
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as getAvailability } from '../calendar/availability/route';
import { GET as getCalendar } from '../calendar/route';
import { GET as getOverview } from '../history/overview/route';
import { GET as getHistory } from '../history/route';
import { GET as getUpcoming } from '../upcoming/route';

import { err } from '@/types/result';

import type * as SessionsAdapter from '@/app/(main)/sessions/adapter';

const { getUser, load, logError, maybeSingle } = vi.hoisted(() => ({
  getUser: vi.fn(),
  load: vi.fn(),
  logError: vi.fn(),
  maybeSingle: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
  }),
  createDbClient: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: logError }) }));
vi.mock('@/app/(main)/sessions/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof SessionsAdapter>()),
  getCalendarAvailability: load,
  getCalendarSessions: load,
  getHistoryOverview: load,
  getHistorySessions: load,
  getNextUpcomingSession: load,
  getUpcomingSessions: load,
}));

const request = (path: string) =>
  new NextRequest(`http://localhost/api/sessions/${path}`);

const ROUTES: [string, () => Promise<Response>, string][] = [
  [
    '一覧',
    () => getUpcoming(request('upcoming?group=scheduled')),
    '参加予定のセッションを取得できませんでした',
  ],
  [
    '次の開催まで',
    () => getUpcoming(request('upcoming?mode=next')),
    '参加予定のセッションを取得できませんでした',
  ],
  [
    'カレンダー',
    () => getCalendar(request('calendar?year=2026&month=12')),
    'カレンダーのセッションを取得できませんでした',
  ],
  [
    '重ねるスケジュール',
    () => getAvailability(request('calendar/availability?year=2026&month=12')),
    'カレンダーのスケジュールを取得できませんでした',
  ],
  [
    '過去のセッションの一覧',
    () => getHistory(request('history')),
    '過去のセッションを取得できませんでした',
  ],
  [
    '過去のセッションの集計',
    () => getOverview(),
    '過去のセッションの集計を取得できませんでした',
  ],
];

const AUTH_ERROR = 'auth-server.internal に接続できません';
const DB_ERROR = 'relation users does not exist';

describe('セッションの取得の失敗', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({
      data: { user: { id: 'auth-1' } },
      error: null,
    });
    maybeSingle.mockResolvedValue({ data: { user_id: 'user-1' }, error: null });
  });

  describe.each(ROUTES)('%s', (_, get) => {
    const expectRefused = async (status: number, message: string) => {
      const response = await get();

      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ error: message });
      expect(load).not.toHaveBeenCalled();
    };

    it('ログインしていなければ 401 を返し、セッションを読まない', async () => {
      getUser.mockResolvedValue({
        data: { user: null },
        error: new AuthSessionMissingError(),
      });

      await expectRefused(401, 'ログインが必要です');
    });

    it('初回の登録を終えていなければ 403 を返し、セッションを読まない', async () => {
      maybeSingle.mockResolvedValue({ data: null, error: null });

      await expectRefused(
        403,
        'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
      );
    });

    it.each([
      [
        '認証の問い合わせ',
        () =>
          getUser.mockResolvedValue({
            data: { user: null },
            error: new AuthRetryableFetchError(AUTH_ERROR, 503),
          }),
      ],
      [
        '利用者情報の取得',
        () =>
          maybeSingle.mockResolvedValue({
            data: null,
            error: { message: DB_ERROR, code: '42P01' },
          }),
      ],
    ])('%sに失敗したら 503 を返し、原因の文面を応答に含めない', async (_, fail) => {
      fail();

      await expectRefused(
        503,
        '利用者を確認できませんでした。時間をおいて再度お試しください',
      );
    });
  });

  it(
    'データベースの失敗で返せないとき、決まった文言だけを返し、原因はログに残す',
    { meta: { criteria: ['sessions.list.error.api-message-hidden'] } },
    async () => {
      const cause = new Error(DB_ERROR);
      load.mockResolvedValue(err(cause));

      for (const [name, get, message] of ROUTES) {
        logError.mockClear();
        const response = await get();

        expect(response.status, name).toBe(503);
        expect(await response.json(), name).toEqual({ error: message });
        expect(logError.mock.calls.flat(), name).toContain(cause);
      }
    },
  );
});
