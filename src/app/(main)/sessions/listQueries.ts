import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
} from '@tanstack/react-query';
import { isNil } from 'ramda';

import { getQueryClient } from '@/lib/queryClient';

import type { QueryKey } from '@tanstack/react-query';
import type {
  CalendarAvailabilityData,
  CalendarData,
  HistoryOverview,
  HistorySession,
  HistorySortOption,
  NextUpcomingSession,
  PublicSession,
  PublicSortOption,
  RoleFilterValue,
  SearchResult,
  StatusFilterValue,
  UpcomingSessionPage,
  UpcomingSortOption,
} from './interface';
import type { PublicSearchPhase } from './publicSearchPhases';
import type { UpcomingListGroup } from './upcomingGroups';

type PublicListParams = {
  systems: string[];
  phases: PublicSearchPhase[];
  dateFrom?: string | null;
  dateTo?: string | null;
  q?: string;
  following?: boolean;
};

const PAGE_SIZE = 20;
const sessionLists = ['sessions'] as const;

/** 閲覧者と確定条件で一覧キャッシュを識別する。 */
export const sessionListKeys = {
  all: sessionLists,
  nextUpcoming: (viewerId: string | null) =>
    [...sessionLists, 'nextUpcoming', viewerId] as const,
  upcoming: (
    viewerId: string | null,
    sort: UpcomingSortOption,
    group: UpcomingListGroup,
  ) => [...sessionLists, 'upcoming', viewerId, sort, group] as const,
  public: (viewerId: string | null, query: string) =>
    [...sessionLists, 'public', viewerId, query] as const,
  history: (viewerId: string | null, query: string) =>
    [...sessionLists, 'history', viewerId, query] as const,
  historyOverview: (viewerId: string | null) =>
    [...sessionLists, 'historyOverview', viewerId] as const,
  calendar: (viewerId: string | null, year: number, month: number) =>
    [...sessionLists, 'calendar', viewerId, year, month] as const,
  calendarAvailability: (
    viewerId: string | null,
    year: number,
    month: number,
  ) =>
    [...sessionLists, 'calendarAvailability', viewerId, year, month] as const,
};

/** 募集の確定条件を API のパラメータ名でシリアライズする。 */
export const buildApiQueryString = (
  params: PublicListParams,
  sort: PublicSortOption,
) => {
  const query = new URLSearchParams();
  if (params.systems.length > 0) query.set('systems', params.systems.join(','));
  query.set('phases', params.phases.join(','));
  if (!isNil(params.dateFrom) && params.dateFrom !== '')
    query.set('dateFrom', params.dateFrom);
  if (!isNil(params.dateTo) && params.dateTo !== '')
    query.set('dateTo', params.dateTo);
  if (!isNil(params.q) && params.q !== '') query.set('q', params.q);
  if (params.following) query.set('following', 'true');
  if (sort !== 'date_asc') query.set('sort', sort);
  return query.toString();
};

/** 履歴の確定条件を API のパラメータ名でシリアライズする。 */
export const buildHistoryApiQueryString = (
  roles: RoleFilterValue[],
  statuses: StatusFilterValue[],
  systems: string[],
  sort: HistorySortOption,
) => {
  const query = new URLSearchParams({ sort });
  if (roles.length > 0) query.set('roles', roles.join(','));
  if (statuses.length > 0) query.set('statuses', statuses.join(','));
  if (systems.length > 0) query.set('systems', systems.join(','));
  return query.toString();
};

const buildPaginatedUrl = (path: string, query: string, offset: number) => {
  const params = new URLSearchParams(query);
  params.set('limit', String(PAGE_SIZE));
  params.set('offset', String(offset));
  return `${path}?${params}`;
};

/** 参加予定 API の URL を組み立てる。 */
export const buildUpcomingListUrl = (
  sort: UpcomingSortOption,
  group: UpcomingListGroup,
  offset: number,
) =>
  buildPaginatedUrl(
    '/api/sessions/upcoming',
    new URLSearchParams({ sort, group }).toString(),
    offset,
  );

/** 募集 API の URL を組み立てる。 */
export const buildPublicListUrl = (query: string, offset: number) =>
  buildPaginatedUrl('/api/sessions/search', query, offset);

/** 参加履歴 API の URL を組み立てる。 */
export const buildHistoryListUrl = (query: string, offset: number) =>
  buildPaginatedUrl('/api/sessions/history', query, offset);

/** 履歴集計 API の URL を返す。 */
export const buildHistoryOverviewUrl = () => '/api/sessions/history/overview';

/** month は API と同じ 1〜12 を受け取る。 */
export const buildCalendarUrl = (year: number, month: number) =>
  `/api/sessions/calendar?year=${year}&month=${month}`;

export const buildCalendarAvailabilityUrl = (year: number, month: number) =>
  `/api/sessions/calendar/availability?year=${year}&month=${month}`;

/** 閲覧者が切り替わったときは前の結果を引き継がない。 */
const keepPreviousViewerData = <T>(
  previous: T | undefined,
  previousQuery: { queryKey: QueryKey } | undefined,
  viewerId: string | null,
) =>
  previousQuery?.queryKey[2] === viewerId
    ? keepPreviousData(previous)
    : undefined;

/** 一覧の API が失敗を返したときのエラー。条件の誤りと障害を見分けるために HTTP ステータスを持つ。 */
export class SessionListRequestError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`セッション一覧を取得できませんでした (${status})`);
    this.name = 'SessionListRequestError';
    this.status = status;
  }
}

const fetchSessionData = async <T>(
  url: string,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<T> => {
  const response = await fetcher(url, { signal, cache: 'no-store' });
  if (!response.ok) {
    throw new SessionListRequestError(response.status);
  }
  return response.json();
};

const sessionListQueryOptions = <
  TPage extends SearchResult<unknown>,
  TKey extends readonly [string, string, string | null, ...unknown[]],
>(
  queryKey: TKey,
  buildUrl: (offset: number) => string,
  fetcher: typeof fetch,
) =>
  infiniteQueryOptions({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      fetchSessionData<TPage>(buildUrl(pageParam), signal, fetcher),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages, lastOffset) => {
      const loadedCount = pages.reduce(
        (count, page) => count + page.sessions.length,
        0,
      );
      return lastPage.sessions.length > 0 && loadedCount < lastPage.totalCount
        ? lastOffset + PAGE_SIZE
        : undefined;
    },
    placeholderData: (previous, previousQuery) =>
      keepPreviousViewerData(previous, previousQuery, queryKey[2]),
  });

/** 参加予定の各グループを先行取得と一覧表示で共有する。 */
export const upcomingListQueryOptions = (
  viewerId: string | null,
  sort: UpcomingSortOption,
  group: UpcomingListGroup,
  fetcher: typeof fetch = fetch,
) => {
  const queryKey = sessionListKeys.upcoming(viewerId, sort, group);
  const options = sessionListQueryOptions<UpcomingSessionPage, typeof queryKey>(
    queryKey,
    (offset) => buildUpcomingListUrl(sort, group, offset),
    fetcher,
  );

  return {
    ...options,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[4] === group
        ? keepPreviousViewerData(previous, previousQuery, viewerId)
        : undefined,
  } satisfies typeof options;
};

/** 募集の検索を先行取得と一覧表示で共有する。 */
export const publicListQueryOptions = (
  viewerId: string | null,
  query: string,
  fetcher: typeof fetch = fetch,
) => {
  const queryKey = sessionListKeys.public(viewerId, query);
  return sessionListQueryOptions<SearchResult<PublicSession>, typeof queryKey>(
    queryKey,
    (offset) => buildPublicListUrl(query, offset),
    fetcher,
  );
};

/** 履歴の検索を先行取得と一覧表示で共有する。 */
export const historyListQueryOptions = (
  viewerId: string | null,
  query: string,
  fetcher: typeof fetch = fetch,
) => {
  const queryKey = sessionListKeys.history(viewerId, query);
  return sessionListQueryOptions<SearchResult<HistorySession>, typeof queryKey>(
    queryKey,
    (offset) => buildHistoryListUrl(query, offset),
    fetcher,
  );
};

/** 履歴の絞り込み条件に依存しない集計を閲覧者ごとに取得する。 */
export const historyOverviewQueryOptions = (
  viewerId: string | null,
  fetcher: typeof fetch = fetch,
) =>
  queryOptions({
    queryKey: sessionListKeys.historyOverview(viewerId),
    enabled: !isNil(viewerId),
    queryFn: ({ signal }) =>
      fetchSessionData<HistoryOverview>(
        buildHistoryOverviewUrl(),
        signal,
        fetcher,
      ),
  });

/** 閲覧者の今日以降の最初の確定日程を取得する。 */
export const nextUpcomingSessionQueryOptions = (
  viewerId: string | null,
  fetcher: typeof fetch = fetch,
) =>
  queryOptions({
    queryKey: sessionListKeys.nextUpcoming(viewerId),
    enabled: !isNil(viewerId),
    queryFn: ({ signal }) =>
      fetchSessionData<NextUpcomingSession | null>(
        '/api/sessions/upcoming?mode=next',
        signal,
        fetcher,
      ),
  });

/** 閲覧者と月に対応するカレンダーを取得する。 */
export const calendarQueryOptions = (
  viewerId: string | null,
  year: number,
  month: number,
  fetcher: typeof fetch = fetch,
) =>
  queryOptions({
    queryKey: sessionListKeys.calendar(viewerId, year, month),
    queryFn: ({ signal }) =>
      fetchSessionData<CalendarData>(
        buildCalendarUrl(year, month),
        signal,
        fetcher,
      ),
    placeholderData: (previous, previousQuery) =>
      keepPreviousViewerData(previous, previousQuery, viewerId),
  });

export const calendarAvailabilityQueryOptions = (
  viewerId: string | null,
  year: number,
  month: number,
  fetcher: typeof fetch = fetch,
) =>
  queryOptions({
    queryKey: sessionListKeys.calendarAvailability(viewerId, year, month),
    queryFn: ({ signal }) =>
      fetchSessionData<CalendarAvailabilityData>(
        buildCalendarAvailabilityUrl(year, month),
        signal,
        fetcher,
      ),
    placeholderData: (previous, previousQuery) =>
      keepPreviousViewerData(previous, previousQuery, viewerId),
  });

/** セッションと募集の取得済み一覧を無効化する。 */
export const markSessionListsDirty = () => {
  void getQueryClient().invalidateQueries({ queryKey: sessionListKeys.all });
};
