import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';

import { scenarioListQueryOptions } from '../listQuery';

import type { SortOption } from '../interface';
import type { FilterParams } from '../searchParams';

type ScenarioListConditions = {
  viewerId: string | null;
  filter: FilterParams;
  sort: SortOption;
};

type UseRetainedScenarioListOptions = ScenarioListConditions & {
  /** いまの条件の一覧を取得できているか */
  isLoaded: boolean;
};

/**
 * 直前に取得できた条件の一覧。条件や並び順を変えた取得に失敗したときに、出し続けるために使う。
 * 結果を写し取らずに条件だけを覚え、お気に入りの変更などもキャッシュから反映する。
 */
export const useRetainedScenarioList = ({
  viewerId,
  filter,
  sort,
  isLoaded,
}: UseRetainedScenarioListOptions) => {
  const [lastLoaded, setLastLoaded] = useState<ScenarioListConditions>({
    viewerId,
    filter,
    sort,
  });
  if (
    isLoaded &&
    (lastLoaded.viewerId !== viewerId ||
      lastLoaded.filter !== filter ||
      lastLoaded.sort !== sort)
  ) {
    setLastLoaded({ viewerId, filter, sort });
  }
  const { data } = useInfiniteQuery({
    ...scenarioListQueryOptions(
      lastLoaded.viewerId,
      lastLoaded.filter,
      lastLoaded.sort,
    ),
    enabled: false,
  });
  // 個人の分類件数を含むので、閲覧者が切り替わったら前の結果を引き継がない。
  return lastLoaded.viewerId === viewerId ? data : undefined;
};
