import { describe, expect, it } from 'vitest';

import { createScenario } from '../_components/ScenarioListPanel/fixtures';
import {
  buildScenarioSearchUrl,
  scenarioListKeys,
  scenarioListQueryOptions,
} from '../listQuery';
import { DEFAULT_FILTER, loadSearchParams } from '../searchParams';

import type { SearchResult } from '../interface';
import type { FilterParams } from '../searchParams';

describe('scenarioListKeys', () => {
  it('選択順や重複、検索語の前後の空白にかかわらず、同じ条件を同じキーにする', () => {
    const filter = {
      ...DEFAULT_FILTER,
      q: ' 港町 ',
      systems: ['coc7', 'coc6', 'coc7'],
      notTags: ['modern', 'horror', 'modern'],
      notAuthor: [' 鈴木 ', '山田,太郎'],
    } satisfies FilterParams;

    expect(scenarioListQueryOptions(null, filter, 'newest').queryKey).toEqual(
      scenarioListKeys.list(
        null,
        {
          ...DEFAULT_FILTER,
          q: '港町',
          systems: ['coc6', 'coc7'],
          notTags: ['horror', 'modern'],
          notAuthor: ['山田,太郎', '鈴木'],
        },
        'newest',
      ),
    );
  });

  it('閲覧者・検索条件・並び順ごとにキーを分ける', () => {
    const key = scenarioListKeys.list(null, DEFAULT_FILTER, 'newest');

    expect(key).toEqual([...scenarioListKeys.all, null, expect.any(String)]);
    expect(scenarioListKeys.all).toEqual(['scenarios', 'list']);
    expect(
      scenarioListKeys.list('viewer', DEFAULT_FILTER, 'newest'),
    ).not.toEqual(key);
    expect(scenarioListKeys.list(null, DEFAULT_FILTER, 'oldest')).not.toEqual(
      key,
    );
    expect(
      scenarioListKeys.list(null, { ...DEFAULT_FILTER, q: '港町' }, 'newest'),
    ).not.toEqual(key);
  });
});

describe('buildScenarioSearchUrl', () => {
  it('既定の検索条件にはページ指定だけを付ける', () => {
    expect(buildScenarioSearchUrl(DEFAULT_FILTER, 'newest', 0)).toBe(
      '/api/scenarios/search?limit=20&offset=0',
    );
  });

  it('検索条件と並び順を復元でき、追加ページの開始位置を渡す', () => {
    const filter = {
      ...DEFAULT_FILTER,
      q: '港町 & 森',
      notAuthor: ['山田,太郎'],
      is: 'fav',
    } satisfies FilterParams;
    const url = new URL(
      buildScenarioSearchUrl(filter, 'playtime_asc', 40),
      'https://example.test',
    );

    expect(url.pathname).toBe('/api/scenarios/search');
    expect(loadSearchParams(url.searchParams)).toEqual({
      ...filter,
      sort: 'playtime_asc',
    });
    expect(url.searchParams.get('limit')).toBe('20');
    expect(url.searchParams.get('offset')).toBe('40');
  });
});

describe('scenarioListQueryOptions', () => {
  it('全ページの取得件数が最新の総件数に達するまで次のオフセットを返す', () => {
    const { getNextPageParam, initialPageParam } = scenarioListQueryOptions(
      null,
      DEFAULT_FILTER,
      'newest',
    );
    const firstPage = {
      scenarios: [createScenario()],
      totalCount: 3,
      categoryCounts: { all: 3, fav: null, played: null, unplayed: null },
    } satisfies SearchResult;
    const secondPage = {
      ...firstPage,
      scenarios: [createScenario({ scenarioId: 'scenario-second' })],
    } satisfies SearchResult;
    const lastPage = { ...secondPage, totalCount: 2 };

    expect(initialPageParam).toBe(0);
    expect(getNextPageParam?.(firstPage, [firstPage], 0, [0])).toBe(20);
    expect(
      getNextPageParam?.(secondPage, [firstPage, secondPage], 20, [0, 20]),
    ).toBe(40);
    expect(
      getNextPageParam?.(lastPage, [firstPage, lastPage], 20, [0, 20]),
    ).toBeUndefined();
  });
});
