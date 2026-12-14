import { useInfiniteQuery } from '@tanstack/react-query';
import { isNil } from 'ramda';

import { upcomingListQueryOptions } from '../../listQueries';

import type { InfiniteData } from '@tanstack/react-query';
import type { UpcomingSessionPage, UpcomingSortOption } from '../../interface';
import type { UPCOMING_GROUPS } from '../../upcomingGroups';

const selectCounts = ({ pages }: InfiniteData<UpcomingSessionPage>) => {
  const page = pages.at(-1);
  return page
    ? { totalCount: page.totalCount, recruitingCount: page.recruitingCount }
    : undefined;
};

/** 予定一覧と同じキャッシュから表示グループごとの件数を読む。 */
export const useUpcomingGroupCounts = (
  viewerId: string,
  sort: UpcomingSortOption,
  group: (typeof UPCOMING_GROUPS)[number],
  enabled: boolean,
  fetcher?: typeof fetch,
) => {
  const { data: scheduled } = useInfiniteQuery({
    ...upcomingListQueryOptions(viewerId, sort, 'scheduled', fetcher),
    enabled,
    select: selectCounts,
  });
  const { data: unscheduled } = useInfiniteQuery({
    ...upcomingListQueryOptions(viewerId, sort, 'unscheduled', fetcher),
    enabled,
    select: selectCounts,
  });
  const filteredGroup =
    group === 'adjusting' || group === 'recruiting' ? group : null;
  const { data: filtered } = useInfiniteQuery({
    ...upcomingListQueryOptions(
      viewerId,
      sort,
      filteredGroup ?? 'unscheduled',
      fetcher,
    ),
    enabled: enabled && !isNil(filteredGroup),
    select: selectCounts,
  });

  const unfilteredRecruiting = unscheduled?.recruitingCount;
  const unfilteredAdjusting =
    !isNil(unscheduled) && !isNil(unfilteredRecruiting)
      ? unscheduled.totalCount - unfilteredRecruiting
      : undefined;
  const adjusting =
    filteredGroup === 'adjusting'
      ? (filtered?.totalCount ?? unfilteredAdjusting)
      : unfilteredAdjusting;
  const recruiting =
    filteredGroup === 'recruiting'
      ? (filtered?.totalCount ?? unfilteredRecruiting)
      : unfilteredRecruiting;

  return {
    all:
      !isNil(scheduled) && !isNil(unscheduled)
        ? scheduled.totalCount + unscheduled.totalCount
        : undefined,
    scheduled: scheduled?.totalCount,
    adjusting,
    recruiting,
  };
};
