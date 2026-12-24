import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { err, ok } from '@/types/result';

import type * as CurrentUser from '@/lib/currentUser';

const { getCurrentUserId, logError, searchFeedbacks } = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  logError: vi.fn(),
  searchFeedbacks: vi.fn(),
}));

vi.mock('@/lib/currentUser', async (importOriginal) => ({
  ...(await importOriginal<typeof CurrentUser>()),
  getCurrentUserId,
}));
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: logError }) }));
vi.mock('@/app/(main)/feedback/adapter', () => ({ searchFeedbacks }));

const VIEWER_ID = 'app-user-id';

const search = (query = '') =>
  GET(new NextRequest(`http://localhost/api/feedback/search${query}`));

describe('GET /api/feedback/search', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(ok(VIEWER_ID));
    searchFeedbacks.mockResolvedValue(ok({ feedbacks: [], totalCount: 0 }));
  });

  it('検索の結果に、見ている人の ID を添えて返す', async () => {
    const response = await search();

    expect(searchFeedbacks).toHaveBeenCalledExactlyOnceWith(
      {},
      'votes',
      20,
      0,
      VIEWER_ID,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      feedbacks: [],
      totalCount: 0,
      userId: VIEWER_ID,
    });
  });

  it('自分の投稿だけの検索は、見ている人の投稿に絞る', async () => {
    await search('?mine=true');

    expect(searchFeedbacks).toHaveBeenCalledExactlyOnceWith(
      { mine: true, userId: VIEWER_ID },
      'votes',
      20,
      0,
      VIEWER_ID,
    );
  });

  it('ステータスを1つも選んでいなければ、検索せずに0件を返す', async () => {
    const response = await search('?statuses=');

    expect(searchFeedbacks).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({
      feedbacks: [],
      totalCount: 0,
      userId: VIEWER_ID,
    });
  });

  it(
    'データベースの失敗で返せないとき、決まった文言だけを 503 で返し、原因はログに残す',
    { meta: { commonEvidence: ['feedback-search-load-failure'] } },
    async () => {
      const cause = new Error('relation feedbacks does not exist');
      searchFeedbacks.mockResolvedValue(err(cause));

      const response = await search();

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: 'フィードバックの一覧を取得できませんでした',
      });
      expect(logError.mock.calls.flat()).toContain(cause);
    },
  );
});
