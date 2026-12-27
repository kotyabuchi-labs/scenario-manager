import {
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as getElementImage } from '../feedback/elements/[feedbackId]/image/route';
import { GET as getScreenshot } from '../feedback/screenshots/[...key]/route';
import { GET as searchFeedbacks } from '../feedback/search/route';
import { GET as getNotificationSummary } from '../notifications/summary/route';
import { GET as getAvailability } from '../sessions/calendar/availability/route';
import { GET as getCalendar } from '../sessions/calendar/route';
import { GET as getHistoryOverview } from '../sessions/history/overview/route';
import { GET as getHistory } from '../sessions/history/route';
import { GET as searchSessions } from '../sessions/search/route';
import { GET as getUpcoming } from '../sessions/upcoming/route';

const { createDbClient, getCloudflareContext, getUser, maybeSingle } =
  vi.hoisted(() => ({
    createDbClient: vi.fn(),
    getCloudflareContext: vi.fn(),
    getUser: vi.fn(),
    maybeSingle: vi.fn(),
  }));
// データの取得は createDbClient と R2 だけを通るので、呼ばれていなければ何も読んでいない
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: () => ({ select: () => ({ maybeSingle }) }),
  }),
  createDbClient,
}));
vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext }));

const request = (path: string) =>
  new NextRequest(`http://localhost/api/${path}`);

const SCREENSHOT_KEY = [
  'feedback-screenshots',
  '1735689600000-123e4567-e89b-42d3-a456-426614174000.png',
];

/** ログインを必要とするデータを返す、すべての HTTP の取得。 */
const ROUTES: [string, () => Promise<Response>][] = [
  ['通知の要約', () => getNotificationSummary()],
  [
    '参加予定のセッション',
    () => getUpcoming(request('sessions/upcoming?group=scheduled')),
  ],
  [
    'カレンダー',
    () => getCalendar(request('sessions/calendar?year=2026&month=12')),
  ],
  [
    '重ねるスケジュール',
    () =>
      getAvailability(
        request('sessions/calendar/availability?year=2026&month=12'),
      ),
  ],
  ['過去のセッション', () => getHistory(request('sessions/history'))],
  ['過去のセッションの集計', () => getHistoryOverview()],
  [
    'フォロー中の主催者の募集の検索',
    () => searchSessions(request('sessions/search?following=true')),
  ],
  [
    'フィードバックの検索',
    () => searchFeedbacks(request('feedback/search?mine=true')),
  ],
  [
    'フィードバックの画像',
    () =>
      getScreenshot(request('feedback/screenshots'), {
        params: Promise.resolve({ key: SCREENSHOT_KEY }),
      }),
  ],
  [
    'フィードバックの要素の画像',
    () =>
      getElementImage(request('feedback/elements'), {
        params: Promise.resolve({ feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FAV' }),
      }),
  ],
];

const expectRefused = async (status: number, error: string) => {
  for (const [name, get] of ROUTES) {
    const response = await get();

    expect(response.status, name).toBe(status);
    // 本文が理由の文言だけなので、データも障害の文面も含まれない
    expect(await response.json(), name).toEqual({ error });
  }
  expect(createDbClient).not.toHaveBeenCalled();
  expect(getCloudflareContext).not.toHaveBeenCalled();
};

describe('ログインを必要とするデータの HTTP での取得', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({
      data: { user: { id: 'auth-1' } },
      error: null,
    });
    maybeSingle.mockResolvedValue({ data: { user_id: 'user-1' }, error: null });
  });

  it(
    'ログインしていなければ 401 を返し、データを読まない',
    {
      meta: {
        commonEvidence: [
          'feedback-search-signed-out',
          'feedback-screenshot-signed-out',
        ],
      },
    },
    async () => {
      getUser.mockResolvedValue({
        data: { user: null },
        error: new AuthSessionMissingError(),
      });

      await expectRefused(401, 'ログインが必要です');
    },
  );

  it(
    '初回の登録を終えていなければ 403 を返し、データを読まない',
    {
      meta: {
        criteria: ['auth.viewer.api-unregistered'],
        commonEvidence: [
          'feedback-search-unregistered',
          'feedback-screenshot-unregistered',
        ],
      },
    },
    async () => {
      maybeSingle.mockResolvedValue({ data: null, error: null });

      await expectRefused(
        403,
        'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
      );
    },
  );

  it(
    '認証か利用者情報の取得に失敗したら 503 を返し、障害の文面を含めない',
    {
      meta: {
        criteria: ['auth.viewer.api-unavailable'],
        commonEvidence: [
          'feedback-search-unavailable',
          'feedback-screenshot-unavailable',
        ],
      },
    },
    async () => {
      const message =
        '利用者を確認できませんでした。時間をおいて再度お試しください';
      maybeSingle.mockResolvedValue({
        data: null,
        error: { message: 'relation users does not exist', code: '42P01' },
      });
      await expectRefused(503, message);

      getUser.mockResolvedValue({
        data: { user: null },
        error: new AuthRetryableFetchError('auth-server.internal', 503),
      });
      await expectRefused(503, message);
    },
  );
});
