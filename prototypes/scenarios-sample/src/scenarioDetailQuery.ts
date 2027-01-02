import {
  type InfiniteData,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';
import { isNotFound } from '@tanstack/react-router';
import { isNil } from 'ramda';

import { getScenarioDetail } from './api';

import { reviewListQueryOptions } from '@/app/(main)/scenarios/[id]/reviewQueries';
import { scenarioListKeys } from '@/app/(main)/scenarios/listQuery';

import type { ScenarioDetail } from '@/app/(main)/scenarios/[id]/interface';
import type {
  ScenarioListItem,
  SearchResult,
} from '@/app/(main)/scenarios/interface';

/** 一覧が持っている分。評価の平均と件数は、詳細の API が届くまで分からない */
export type ScenarioSummary = Omit<ScenarioDetail, 'avgRating' | 'reviewCount'>;

const details = ['scenarios', 'detail'] as const;

/** 閲覧者ごとに分け、ログアウトや切り替えのあとに前の人の値を出さない */
export const scenarioDetailQueryOptions = (
  viewerId: string | null,
  scenarioId: string,
) =>
  queryOptions({
    queryKey: [...details, viewerId, scenarioId],
    queryFn: ({ signal }) => getScenarioDetail(scenarioId, signal),
    // 前に見た内容はすぐ出すが、開くたびに必ず取り直す
    staleTime: 0,
    retry: (failureCount, error) => !isNotFound(error) && failureCount < 1,
  });

const toSummary = ({
  scenarioTags = [],
  tags = scenarioTags.map(({ tag }) => tag),
  ...scenario
}: ScenarioListItem): ScenarioSummary => ({ ...scenario, tags });

/** 読み込み済みの一覧から、いちばん新しく取得したシナリオの情報を探す */
export const findScenarioSummary = (
  queryClient: QueryClient,
  viewerId: string | null,
  scenarioId: string,
) => {
  const item = queryClient
    .getQueryCache()
    .findAll({ queryKey: [...scenarioListKeys.all, viewerId] })
    .toSorted((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
    .flatMap(
      ({ state }) =>
        (state.data as InfiniteData<SearchResult> | undefined)?.pages ?? [],
    )
    .flatMap(({ scenarios }) => scenarios)
    .find((scenario) => scenario.scenarioId === scenarioId);
  return isNil(item) ? undefined : toSummary(item);
};

/**
 * 詳細を開くときの読み込み。先に出せるもの（前に見た詳細か、一覧の情報）があれば待たない。
 * 無ければ待つので、その間は骨組みが出る。
 */
export const loadScenarioDetail = (
  queryClient: QueryClient,
  viewerId: string | null,
  scenarioId: string,
): Promise<unknown> | undefined => {
  const options = scenarioDetailQueryOptions(viewerId, scenarioId);
  const canShowNow =
    !isNil(queryClient.getQueryData(options.queryKey)) ||
    !isNil(findScenarioSummary(queryClient, viewerId, scenarioId));
  const loading = queryClient.fetchQuery(options).then(({ reviewPage }) => {
    // 前に見たレビューの一覧を出しているときは、取り直した1ページ目に入れ替える
    const { queryKey } = reviewListQueryOptions(scenarioId, 'newest');
    queryClient.setQueryData(queryKey, (current) =>
      isNil(current) || isNil(reviewPage) || current.pages.length > 1
        ? undefined
        : { pages: [reviewPage], pageParams: [null] },
    );
  });
  if (!canShowNow) return loading;
  // 失敗は画面の側の useQuery が受け取って出す
  loading.catch(() => undefined);
  return undefined;
};

/**
 * 保存のあとに呼ぶ。開いている詳細は取り直しを待ち、前に見ただけの詳細は捨てる
 * （次に開いたとき、保存を反映した一覧の情報から出す）。
 */
export const refreshScenarioDetails = async (queryClient: QueryClient) => {
  queryClient.removeQueries({ queryKey: details, type: 'inactive' });
  await queryClient.invalidateQueries({ queryKey: details });
};
