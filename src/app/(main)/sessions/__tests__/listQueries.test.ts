import { QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { createPublicSession } from '../__mocks__/sessionMocks';
import {
  buildApiQueryString,
  buildCalendarAvailabilityUrl,
  buildCalendarUrl,
  buildHistoryApiQueryString,
  buildHistoryListUrl,
  buildHistoryOverviewUrl,
  buildPublicListUrl,
  buildUpcomingListUrl,
  calendarAvailabilityQueryOptions,
  calendarQueryOptions,
  historyListQueryOptions,
  historyOverviewQueryOptions,
  markSessionListsDirty,
  nextUpcomingSessionQueryOptions,
  publicListQueryOptions,
  sessionListKeys,
  upcomingListQueryOptions,
} from '../listQueries';

import { createTestQueryClient } from '@/__tests__/helpers/queryClient';
import { getQueryClient } from '@/lib/queryClient';

import type { HistoryOverview, PublicSearchResult } from '../interface';

vi.mock('@/lib/queryClient', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/queryClient')>();
  return { ...original, getQueryClient: vi.fn(original.getQueryClient) };
});

describe('sessionListKeys', () => {
  it('一覧種別ごとに閲覧者と取得条件をキーに含める', () => {
    expect(sessionListKeys.all).toEqual(['sessions']);
    expect(sessionListKeys.nextUpcoming('viewer')).toEqual([
      ...sessionListKeys.all,
      'nextUpcoming',
      'viewer',
    ]);
    expect(sessionListKeys.upcoming('viewer', 'date_asc', 'scheduled')).toEqual(
      ['sessions', 'upcoming', 'viewer', 'date_asc', 'scheduled'],
    );
    expect(sessionListKeys.public(null, 'q=港町')).toEqual([
      'sessions',
      'public',
      null,
      'q=港町',
    ]);
    expect(sessionListKeys.history('viewer', 'sort=date_desc')).toEqual([
      'sessions',
      'history',
      'viewer',
      'sort=date_desc',
    ]);
    expect(sessionListKeys.historyOverview('viewer')).toEqual([
      ...sessionListKeys.all,
      'historyOverview',
      'viewer',
    ]);
    expect(sessionListKeys.historyOverview('other-viewer')).not.toEqual(
      sessionListKeys.historyOverview('viewer'),
    );
    expect(sessionListKeys.calendar('viewer', 2026, 11)).toEqual([
      'sessions',
      'calendar',
      'viewer',
      2026,
      11,
    ]);
    expect(sessionListKeys.calendarAvailability('viewer', 2026, 11)).toEqual([
      ...sessionListKeys.all,
      'calendarAvailability',
      'viewer',
      2026,
      11,
    ]);
  });
});

describe('一覧 API の URL', () => {
  it.each([
    'unscheduled',
    'adjusting',
    'recruiting',
  ] as const)('参加予定のグループ %s と並び順にページ指定を付ける', (group) => {
    expect(buildUpcomingListUrl('created_desc', group, 20)).toBe(
      `/api/sessions/upcoming?sort=created_desc&group=${group}&limit=20&offset=20`,
    );
  });

  it('募集の検索語をエンコードし、絞り込みとページ指定を付ける', () => {
    const query = buildApiQueryString(
      {
        systems: ['coc6', 'coc7'],
        phases: ['RECRUITING'],
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        q: '港町 & 森',
      },
      'seats_desc',
    );
    const url = new URL(buildPublicListUrl(query, 40), 'https://example.test');

    expect(url.pathname).toBe('/api/sessions/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      systems: 'coc6,coc7',
      phases: 'RECRUITING',
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      q: '港町 & 森',
      sort: 'seats_desc',
      limit: '20',
      offset: '40',
    });
  });

  it('募集の状態をすべて外す場合に空の状態条件を付ける', () => {
    const query = buildApiQueryString(
      { systems: [], phases: [], dateFrom: '', dateTo: '', q: '' },
      'date_asc',
    );

    expect(buildPublicListUrl(query, 0)).toBe(
      '/api/sessions/search?phases=&limit=20&offset=0',
    );
  });

  it('履歴の絞り込みと並び順にページ指定を付ける', () => {
    const query = buildHistoryApiQueryString(
      ['keeper', 'player'],
      ['completed', 'cancelled'],
      ['coc6', 'coc7'],
      'date_asc',
    );
    const url = new URL(buildHistoryListUrl(query, 0), 'https://example.test');

    expect(url.pathname).toBe('/api/sessions/history');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      sort: 'date_asc',
      roles: 'keeper,player',
      statuses: 'completed,cancelled',
      systems: 'coc6,coc7',
      limit: '20',
      offset: '0',
    });
  });

  it('履歴集計の URL に絞り込みやページ指定を付けない', () => {
    expect(buildHistoryOverviewUrl()).toBe('/api/sessions/history/overview');
  });

  it('カレンダーの年と月を渡す', () => {
    expect(buildCalendarUrl(2027, 1)).toBe(
      '/api/sessions/calendar?year=2027&month=1',
    );
    expect(buildCalendarAvailabilityUrl(2027, 1)).toBe(
      '/api/sessions/calendar/availability?year=2027&month=1',
    );
  });
});

describe('一覧のクエリ設定', () => {
  it('履歴集計を閲覧者ごとに取得し、一覧と一緒に無効化する', async () => {
    const queryClient = createTestQueryClient();
    const data = {
      year: 2026,
      summary: {
        sessionCount: 0,
        keeperCount: 0,
        playMinutes: 0,
        companionCount: 0,
      },
      facets: {
        roles: { keeper: 0, player: 0, spectator: 0 },
        statuses: { completed: 0, cancelled: 0 },
        systems: [],
      },
    } satisfies HistoryOverview;
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json(data));
    const options = historyOverviewQueryOptions('viewer', fetcher);

    expect(options.queryKey).toEqual(sessionListKeys.historyOverview('viewer'));
    expect(options.enabled).toBe(true);
    expect(historyOverviewQueryOptions(null).enabled).toBe(false);
    expect(await queryClient.fetchQuery(options)).toEqual(data);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      '/api/sessions/history/overview',
      { signal: expect.any(AbortSignal), cache: 'no-store' },
    );
    vi.mocked(getQueryClient).mockReturnValueOnce(queryClient);
    markSessionListsDirty();
    expect(queryClient.getQueryState(options.queryKey)?.isInvalidated).toBe(
      true,
    );
  });

  it('直近1件を指定した閲覧者のキーで取得し、一覧の無効化対象に含める', async () => {
    const queryClient = createTestQueryClient();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json(null));
    const options = nextUpcomingSessionQueryOptions('viewer', fetcher);

    expect(options.queryKey).toEqual(sessionListKeys.nextUpcoming('viewer'));
    expect(await queryClient.fetchQuery(options)).toBeNull();
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      '/api/sessions/upcoming?mode=next',
      { signal: expect.any(AbortSignal), cache: 'no-store' },
    );
    await queryClient.invalidateQueries({ queryKey: sessionListKeys.all });
    expect(queryClient.getQueryState(options.queryKey)?.isInvalidated).toBe(
      true,
    );
    expect(nextUpcomingSessionQueryOptions(null).enabled).toBe(false);
  });

  it('すべての一覧で対応する閲覧者と条件のキーを使う', () => {
    expect(
      upcomingListQueryOptions('viewer', 'date_asc', 'scheduled').queryKey,
    ).toEqual(sessionListKeys.upcoming('viewer', 'date_asc', 'scheduled'));
    expect(publicListQueryOptions(null, 'q=港町').queryKey).toEqual(
      sessionListKeys.public(null, 'q=港町'),
    );
    expect(
      historyListQueryOptions('viewer', 'sort=date_desc').queryKey,
    ).toEqual(sessionListKeys.history('viewer', 'sort=date_desc'));
    expect(calendarQueryOptions('viewer', 2026, 11).queryKey).toEqual(
      sessionListKeys.calendar('viewer', 2026, 11),
    );
  });

  it('出したスケジュールを閲覧者と月で取得し、一覧の無効化対象に含める', async () => {
    const queryClient = createTestQueryClient();
    const data = { blocks: [] };
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json(data));
    const options = calendarAvailabilityQueryOptions(
      'viewer',
      2026,
      11,
      fetcher,
    );

    expect(options.queryKey).toEqual(
      sessionListKeys.calendarAvailability('viewer', 2026, 11),
    );
    expect(await queryClient.fetchQuery(options)).toEqual(data);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      '/api/sessions/calendar/availability?year=2026&month=11',
      { signal: expect.any(AbortSignal), cache: 'no-store' },
    );
    await queryClient.invalidateQueries({ queryKey: sessionListKeys.all });
    expect(queryClient.getQueryState(options.queryKey)?.isInvalidated).toBe(
      true,
    );
  });

  it('月を移すときは同じ閲覧者が出したスケジュールだけを引き継ぐ', () => {
    const queryClient = createTestQueryClient();
    const data = {
      blocks: [
        {
          gameSessionId: 'session',
          sessionName: '日程調整中の卓',
          startAt: '2026-11-14T22:00:00+09:00',
          endAt: '2026-11-15T02:00:00+09:00',
        },
      ],
    };
    const previousOptions = calendarAvailabilityQueryOptions(
      'viewer',
      2026,
      11,
    );
    queryClient.setQueryData(previousOptions.queryKey, data);
    const observer = new QueryObserver(queryClient, {
      ...previousOptions,
      enabled: false,
    });

    observer.setOptions({
      ...calendarAvailabilityQueryOptions('viewer', 2026, 12),
      enabled: false,
    });
    expect(observer.getCurrentResult().data).toEqual(data);
    expect(observer.getCurrentResult().isPlaceholderData).toBe(true);

    observer.setOptions({
      ...calendarAvailabilityQueryOptions('other-viewer', 2026, 12),
      enabled: false,
    });
    expect(observer.getCurrentResult().data).toBeUndefined();
    expect(observer.getCurrentResult().isPlaceholderData).toBe(false);
  });

  it('最新の総件数に達するまで次のオフセットを返す', () => {
    const { initialPageParam, getNextPageParam } = publicListQueryOptions(
      null,
      '',
    );
    const firstPage = {
      sessions: [createPublicSession({ gameSessionId: 'first' })],
      totalCount: 3,
    } satisfies PublicSearchResult;
    const secondPage = {
      sessions: [createPublicSession({ gameSessionId: 'second' })],
      totalCount: 3,
    } satisfies PublicSearchResult;
    const lastPage = { ...secondPage, totalCount: 2 };
    const emptyPage = { ...secondPage, sessions: [] };

    expect(initialPageParam).toBe(0);
    expect(getNextPageParam?.(firstPage, [firstPage], 0, [0])).toBe(20);
    expect(
      getNextPageParam?.(secondPage, [firstPage, secondPage], 20, [0, 20]),
    ).toBe(40);
    expect(
      getNextPageParam?.(lastPage, [firstPage, lastPage], 20, [0, 20]),
    ).toBeUndefined();
    expect(
      getNextPageParam?.(emptyPage, [firstPage, emptyPage], 20, [0, 20]),
    ).toBeUndefined();
  });

  it('差し替えた取得関数へページの URL と中断シグナルを渡す', async () => {
    const queryClient = createTestQueryClient();
    const emptyResult = { sessions: [], totalCount: 0 };
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json(emptyResult));

    const result = await queryClient.fetchInfiniteQuery(
      upcomingListQueryOptions('viewer', 'date_asc', 'scheduled', fetcher),
    );

    expect(result).toEqual({ pages: [emptyResult], pageParams: [0] });
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      '/api/sessions/upcoming?sort=date_asc&group=scheduled&limit=20&offset=0',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });
});
