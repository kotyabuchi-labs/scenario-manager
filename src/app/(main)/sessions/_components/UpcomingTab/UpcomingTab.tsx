'use client';

import { Calendar, ListBullets } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { getUpcomingGroupVisibility } from '../../upcomingGroups';
import { CalendarView } from '../CalendarView';
import { SessionPagePanel } from '../SessionPagePanel';
import * as styles from './styles';
import { UpcomingSessionGroup } from './UpcomingSessionGroup';

import { Badge } from '@/components/elements/badge';
import { Select } from '@/components/elements/select/select';
import { ToggleGroup } from '@/components/elements/toggle-group/toggle-group';

import type { ReactNode } from 'react';
import type { ToggleItem } from '@/components/elements/toggle-group/toggle-group';
import type { NextUpcomingSession } from '../../interface';
import type { UpcomingFiltersState } from '../useUpcomingFilters';

type UpcomingTabProps = {
  upcomingFilters: UpcomingFiltersState;
  viewerId?: string | null;
  fetcher?: typeof fetch;
  today: string;
  nextSession?: NextUpcomingSession | null | undefined;
  /** 見出しの横に出す、選んでいるグループの件数（読み込み中は出さない） */
  totalCount?: number | undefined;
  /** 狭い画面で左の列の代わりに出す「絞り込み」 */
  filterAction?: ReactNode;
};

const viewToggleItems: ToggleItem[] = [
  {
    value: 'list',
    item: <ListBullets size={18} aria-hidden />,
    label: 'リスト表示',
  },
  {
    value: 'calendar',
    item: <Calendar size={18} aria-hidden />,
    label: 'カレンダー表示',
  },
];

export const UpcomingTab = ({
  upcomingFilters,
  viewerId = null,
  fetcher,
  today,
  nextSession,
  totalCount,
  filterAction,
}: UpcomingTabProps) => {
  const { params, setParams, listQuery } = upcomingFilters;
  const { group, upcomingSort, view } = params;
  const { showScheduled, unscheduledGroup } = getUpcomingGroupVisibility(group);
  return (
    <SessionPagePanel
      title="セッション"
      headingAction={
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
        // シナリオ一覧と同じく、並び替えを見出しの右に置く。「絞り込み」と表示形式は下の段（styles 参照）
        <>
          <div className={styles.sortSelectWrapper}>
            <Select
              items={[
                { value: 'date_asc', label: '開催日順' },
                { value: 'created_desc', label: '登録日順' },
              ]}
              value={[upcomingSort]}
              onValueChange={({ value: [sort] }) => {
                if (sort === 'date_asc' || sort === 'created_desc')
                  void setParams({ upcomingSort: sort });
              }}
              variant="minimal"
              aria-label="各グループ内の並び替え"
            />
          </div>
          <div className={styles.headerSubRow}>
            {filterAction}
            <div className={styles.viewToggle}>
              <ToggleGroup
                aria-label="セッションの表示形式"
                value={view}
                onValueChange={({ value }) => {
                  if (value === 'list' || value === 'calendar')
                    void setParams({ view: value });
                }}
                items={viewToggleItems}
              />
            </div>
          </div>
        </>
      }
    >
      <div className={styles.contentArea_upcoming}>
        {view === 'calendar' ? (
          <CalendarView
            upcomingFilters={upcomingFilters}
            viewerId={viewerId}
            today={today}
            {...(fetcher ? { fetcher } : {})}
          />
        ) : (
          <>
            {showScheduled ? (
              <UpcomingSessionGroup
                group="scheduled"
                viewerId={viewerId}
                sort={upcomingSort}
                fetcher={fetcher}
                listQuery={listQuery}
                nextSession={nextSession}
              />
            ) : null}
            {isNil(unscheduledGroup) ? null : (
              <UpcomingSessionGroup
                key={unscheduledGroup}
                group={unscheduledGroup}
                viewerId={viewerId}
                sort={upcomingSort}
                fetcher={fetcher}
                listQuery={listQuery}
                nextSession={nextSession}
              />
            )}
          </>
        )}
      </div>
    </SessionPagePanel>
  );
};
