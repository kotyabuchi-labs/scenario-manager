'use client';

import { useId } from 'react';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { isNil } from 'ramda';

import { upcomingListQueryOptions } from '../../listQueries';
import { buildSessionListHref } from '../../routeState';
import {
  getUpcomingGroupVisibility,
  UPCOMING_GROUP_LABELS,
  UPCOMING_GROUPS,
} from '../../upcomingGroups';
import { SessionCompactGroup } from './SessionCompactGroup';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
  browseCompactBackLink,
} from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { Select } from '@/components/elements/select/select';
import { underlineLabel } from '@/styles/interaction';

import type { UpcomingFiltersState } from '../useUpcomingFilters';

type SessionCompactListProps = {
  upcomingFilters: UpcomingFiltersState;
  viewerId: string;
  selectedSessionId?: string | undefined;
  fetcher?: typeof fetch | undefined;
};

/** 詳細ペインの横で、現在の一覧条件を保ったままセッションを切り替える。 */
export const SessionCompactList = ({
  upcomingFilters,
  viewerId,
  selectedSessionId,
  fetcher,
}: SessionCompactListProps) => {
  const titleId = useId();
  const { params, setParams, listQuery } = upcomingFilters;
  const { group, upcomingSort } = params;
  const { showScheduled, unscheduledGroup } = getUpcomingGroupVisibility(group);

  const scheduled = useInfiniteQuery({
    ...upcomingListQueryOptions(viewerId, upcomingSort, 'scheduled', fetcher),
    enabled: showScheduled,
  });
  const unscheduled = useInfiniteQuery({
    ...upcomingListQueryOptions(
      viewerId,
      upcomingSort,
      unscheduledGroup ?? 'unscheduled',
      fetcher,
    ),
    enabled: !isNil(unscheduledGroup),
  });

  const scheduledCount = scheduled.data?.pages.at(-1)?.totalCount;
  const unscheduledCount = unscheduled.data?.pages.at(-1)?.totalCount;
  let totalCount = showScheduled ? scheduledCount : unscheduledCount;
  if (group === 'all') {
    totalCount =
      isNil(scheduledCount) || isNil(unscheduledCount)
        ? undefined
        : scheduledCount + unscheduledCount;
  }

  return (
    <BrowsePanel
      as="nav"
      layout="compact"
      aria-labelledby={titleId}
      fixedHeader={
        <BrowsePanelHeader
          id={titleId}
          title="セッション"
          layout="compact"
          backLink={
            <Link
              href={buildSessionListHref('/sessions', listQuery)}
              className={browseCompactBackLink}
            >
              <ArrowLeft size={18} aria-hidden="true" />
              <span className={underlineLabel}>一覧に戻る</span>
            </Link>
          }
          titleAddon={
            isNil(totalCount) ? null : (
              <>
                <Badge size="sm" variant="muted" aria-hidden="true">
                  {totalCount}
                </Badge>
                <span className={styles.srOnly}>{totalCount}件</span>
              </>
            )
          }
          actions={
            // 選ぶものが少ないので、シートを開かずにその場で切り替える
            <Select
              items={UPCOMING_GROUPS.map((value) => ({
                value,
                label: UPCOMING_GROUP_LABELS[value],
              }))}
              value={[group]}
              onValueChange={({ value: [next] }) => {
                const option = UPCOMING_GROUPS.find((item) => item === next);
                if (!isNil(option)) void setParams({ group: option });
              }}
              variant="minimal"
              aria-label="表示の切り替え"
            />
          }
        />
      }
    >
      <div className={styles.compactList_groups}>
        {showScheduled ? (
          <SessionCompactGroup
            group="scheduled"
            query={scheduled}
            listQuery={listQuery}
            selectedSessionId={selectedSessionId}
          />
        ) : null}
        {isNil(unscheduledGroup) ? null : (
          <SessionCompactGroup
            key={unscheduledGroup}
            group={unscheduledGroup}
            query={unscheduled}
            listQuery={listQuery}
            selectedSessionId={selectedSessionId}
          />
        )}
      </div>
    </BrowsePanel>
  );
};
