import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getScenarioReviews } from '../adapter';

import { createDbClient } from '@/lib/supabase/server';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({ error: logError }),
}));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

const rows = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    user_review_id: `review-${index + 1}`,
    user_id: 'user',
    session: null,
  }));

/** 件数の取得（limit=0）と、一覧の取得への応答を分けて返す。一覧は、求めた件数までに切る。 */
const mockDb = (list: readonly unknown[] | Response, count: Response) =>
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://supabase.example.test', 'test-key', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input) => {
          const limit = Number(
            new URL(String(input)).searchParams.get('limit'),
          );
          if (limit === 0) return count;
          if (list instanceof Response) return list;
          return Response.json(list.slice(0, limit));
        },
      },
    }),
  );
const countOf = (count: number) =>
  Response.json([], { headers: { 'Content-Range': `*/${count}` } });
const failure = () => Response.json({ message: 'db error' }, { status: 400 });

const load = async () => {
  const result = await getScenarioReviews('scenario');
  if (!result.success) throw result.error;
  const { reviews, totalCount, hasMore } = result.data;
  return { loaded: reviews.length, totalCount, hasMore };
};

beforeEach(() => vi.resetAllMocks());

describe('レビューの1ページの取得', () => {
  it(
    '10件までを返し、11件目があるときだけ続きがあると伝える',
    {
      meta: {
        criteria: [
          'scenarios.review.list.first-page#max-ten',
          'scenarios.review.list.load-more#remaining',
        ],
      },
    },
    async () => {
      mockDb(rows(10), countOf(10));
      expect(await load()).toEqual({
        loaded: 10,
        totalCount: 10,
        hasMore: false,
      });

      mockDb(rows(25), countOf(25));
      expect(await load()).toEqual({
        loaded: 10,
        totalCount: 25,
        hasMore: true,
      });
    },
  );

  it('件数だけを取得できなければ、0件ではなく分からないと伝え、レビューは返す', async () => {
    mockDb(rows(11), failure());
    expect(await load()).toEqual({
      loaded: 10,
      totalCount: null,
      hasMore: true,
    });
    expect(logError).toHaveBeenCalledOnce();
  });

  it('レビューを取得できなければ、0件ではなく失敗を返す', async () => {
    mockDb(failure(), countOf(3));
    expect((await getScenarioReviews('scenario')).success).toBe(false);
  });
});
