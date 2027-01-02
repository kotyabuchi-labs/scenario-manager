'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';

import { SessionCompactList } from '../SessionCompactList';
import { SessionsSidePanel } from '../SessionsSidePanel';
import { UpcomingTab } from '../UpcomingTab';
import { useUpcomingFilters } from '../useUpcomingFilters';
import * as styles from './styles';
import { useSessionsSidePanel } from './useSessionsSidePanel';

import {
  browseLayout,
  browseSideColumn,
} from '@/components/blocks/BrowsePanel';
import { FilterSheet } from '@/components/blocks/FilterSheet';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';

type SessionsBrowseProps = {
  viewerId: string;
  today: string;
  fetcher?: typeof fetch;
};

/** 一覧ルートで左の列を表示し、狭い画面では見出しから開けるようにする。 */
export const SessionsBrowse = ({
  viewerId,
  today,
  fetcher,
}: SessionsBrowseProps) => {
  const { isDetailOpen, isListVisible, isWide } = useTwoPaneState();
  const pathname = usePathname();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const upcomingFilters = useUpcomingFilters();
  const { group } = upcomingFilters.params;
  const sidePanel = useSessionsSidePanel(
    upcomingFilters,
    viewerId,
    today,
    !isDetailOpen,
    fetcher,
  );
  const canUseSheet = !isDetailOpen && isWide !== true;
  if (!canUseSheet && isSheetOpen) setIsSheetOpen(false);

  if (isDetailOpen) {
    return isListVisible ? (
      <SessionCompactList
        upcomingFilters={upcomingFilters}
        viewerId={viewerId}
        selectedSessionId={pathname?.split('/')[2]}
        fetcher={fetcher}
      />
    ) : null;
  }

  return (
    <div className={browseLayout}>
      {isWide !== false ? (
        <div className={browseSideColumn}>
          <SessionsSidePanel {...sidePanel} upcomingFilters={upcomingFilters} />
        </div>
      ) : null}
      <UpcomingTab
        upcomingFilters={upcomingFilters}
        viewerId={viewerId}
        today={sidePanel.today}
        nextSession={sidePanel.nextSession}
        totalCount={sidePanel.counts[group]}
        {...(fetcher ? { fetcher } : {})}
        filterAction={
          canUseSheet ? (
            <div className={styles.browse_narrowOnly}>
              <FilterSheet
                activeFilterCount={group === 'all' ? 0 : 1}
                totalCount={sidePanel.counts[group]}
                open={isSheetOpen}
                onOpenChange={setIsSheetOpen}
              >
                <SessionsSidePanel
                  {...sidePanel}
                  upcomingFilters={upcomingFilters}
                  variant="sheet"
                  onNavigate={() => setIsSheetOpen(false)}
                />
              </FilterSheet>
            </div>
          ) : null
        }
      />
    </div>
  );
};
