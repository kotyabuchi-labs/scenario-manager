import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import {
  getScenarioCategoryCounts,
  searchScenarios,
  withScenarioFavorites,
} from '@/app/(main)/scenarios/adapter';
import { ok } from '@/types/result';

vi.mock('@/app/(main)/scenarios/adapter');
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  }),
}));

const counts = { all: 0, fav: null, played: null, unplayed: null };

const search = (query: string) =>
  GET(new NextRequest(`http://localhost/api/scenarios/search${query}`));

/** 検索に渡した件数と開始位置 */
const searchedRange = () =>
  vi.mocked(searchScenarios).mock.lastCall?.slice(2, 4);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(searchScenarios).mockResolvedValue(
    ok({ scenarios: [], totalCount: 0 }),
  );
  vi.mocked(getScenarioCategoryCounts).mockResolvedValue(ok(counts));
  vi.mocked(withScenarioFavorites).mockResolvedValue([]);
});

describe('シナリオ検索 API の取得する範囲', () => {
  it(
    '1回に20件まで取得でき、20件を超える指定は検索せずに拒否する',
    { meta: { criteria: ['scenarios.browse.limit.page-size'] } },
    async () => {
      expect((await search('')).status).toBe(200);
      expect(searchedRange()).toEqual([20, 0]);
      expect((await search('?limit=20&offset=40')).status).toBe(200);
      expect(searchedRange()).toEqual([20, 40]);
      expect((await search('?limit=1')).status).toBe(200);
      expect(searchedRange()).toEqual([1, 0]);

      vi.mocked(searchScenarios).mockClear();
      for (const limit of ['21', '1000']) {
        const response = await search(`?limit=${limit}`);
        expect(response.status, limit).toBe(400);
        expect(await response.json(), limit).toEqual({
          error: '検索条件が正しくありません',
        });
      }
      expect(searchScenarios).not.toHaveBeenCalled();
    },
  );

  it('件数と開始位置が整数でない・範囲の外なら、検索せずに拒否する', async () => {
    for (const query of [
      'limit=0',
      'limit=-1',
      'limit=1.5',
      'limit=abc',
      'limit=20abc',
      'limit=',
      'offset=-1',
      'offset=1.5',
      'offset=abc',
    ])
      expect((await search(`?${query}`)).status, query).toBe(400);
    expect(searchScenarios).not.toHaveBeenCalled();
  });
});
