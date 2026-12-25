import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import {
  getScenarioCategoryCounts,
  searchScenarios,
  withScenarioFavorites,
} from '@/app/(main)/scenarios/adapter';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

import type { SearchResult } from '@/app/(main)/scenarios/interface';
import type { CurrentUserFailure } from '@/lib/currentUser';

vi.mock('@/app/(main)/scenarios/adapter');
vi.mock('@/lib/currentUser');

const counts = { all: 0, fav: null, played: null, unplayed: null };

const search = (query: string) =>
  GET(new NextRequest(`http://localhost/api/scenarios/search${query}`));

/** 検索に渡した件数と開始位置 */
const searchedRange = () =>
  vi.mocked(searchScenarios).mock.lastCall?.slice(2, 4);

const failViewer = (reason: CurrentUserFailure['reason']) =>
  err({ reason, message: '' });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getCurrentUserId).mockResolvedValue(failViewer('unauthenticated'));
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

describe('シナリオ検索 API の分類の件数', () => {
  const guest = { fav: null, played: null, unplayed: null };
  const unavailable = {
    fav: 'unavailable',
    played: 'unavailable',
    unplayed: 'unavailable',
  };
  const readCounts = async (query = '?is=fav') => {
    const response = await search(query);
    expect(response.status).toBe(200);
    const { categoryCounts }: SearchResult = await response.json();
    return categoryCounts;
  };

  it(
    'ログイン済みで件数の取得だけに失敗すると、件数を取得できなかったと返し、ログインが要るとは返さない',
    {
      meta: {
        criteria: ['scenarios.browse.error.category-counts-failed-keeps-list'],
      },
    },
    async () => {
      vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
      vi.mocked(getScenarioCategoryCounts).mockResolvedValue(
        err(new Error('db')),
      );
      expect(await readCounts()).toEqual({
        all: 'unavailable',
        ...unavailable,
      });
    },
  );

  it('未ログインか未登録なら、件数の取得に失敗しても、個人の分類にログインが要ると返す', async () => {
    for (const reason of ['unauthenticated', 'unregistered'] as const) {
      vi.mocked(getCurrentUserId).mockResolvedValue(failViewer(reason));
      vi.mocked(getScenarioCategoryCounts).mockResolvedValue(
        ok({ all: 3, ...guest }),
      );
      expect(await readCounts()).toEqual({ all: 3, ...guest });

      vi.mocked(getScenarioCategoryCounts).mockResolvedValue(
        err(new Error('db')),
      );
      expect(await readCounts()).toEqual({ all: 'unavailable', ...guest });
    }
  });

  it('利用者を確認できないだけなら、個人の分類にログインが要るとは返さない', async () => {
    vi.mocked(getCurrentUserId).mockResolvedValue(failViewer('unavailable'));
    vi.mocked(getScenarioCategoryCounts).mockResolvedValue(
      ok({ all: 3, ...guest }),
    );
    expect(await readCounts('')).toEqual({ all: 3, ...unavailable });
  });
});
