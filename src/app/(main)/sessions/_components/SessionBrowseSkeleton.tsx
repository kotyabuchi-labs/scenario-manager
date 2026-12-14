'use client';

import { useId } from 'react';

import { SessionCompactRowsSkeleton } from './SessionCompactList';
import { SessionListSkeleton } from './SessionList';
import { SessionPagePanel } from './SessionPagePanel';
import * as browseStyles from './SessionsBrowse/styles';
import * as sideStyles from './SessionsSidePanel/styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
  browseCompactBackLink,
} from '@/components/blocks/BrowsePanel';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { Skeleton } from '@/components/elements/skeleton';

/** 一覧スロットのサーバーデータを待つ間も、各画面の面と列を確保する。 */
export const SessionBrowseSkeleton = () => {
  const titleId = useId();
  const { isDetailOpen, isListVisible, isWide } = useTwoPaneState();

  if (!isListVisible) return null;

  if (isDetailOpen) {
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
              <div className={browseCompactBackLink} aria-hidden="true">
                <Skeleton width={108} height={21} withA11y={false} />
              </div>
            }
            actions={
              <div aria-hidden="true">
                <Skeleton
                  variant="rectangle"
                  width={92}
                  height={40}
                  withA11y={false}
                />
              </div>
            }
            summary={<Skeleton width={60} height={12} withA11y={false} />}
          />
        }
      >
        <SessionCompactRowsSkeleton />
      </BrowsePanel>
    );
  }

  return (
    <div className={browseStyles.browse_layout}>
      {isWide !== false ? (
        <div
          className={browseStyles.browse_sideColumn}
          aria-hidden="true"
          inert
        >
          <BrowsePanel layout="filter">
            <div className={sideStyles.stack}>
              <div className={sideStyles.section}>
                <Skeleton width="64%" height={20} withA11y={false} />
                <Skeleton variant="rectangle" height={176} withA11y={false} />
              </div>
              <Skeleton variant="rectangle" height={112} withA11y={false} />
              <Skeleton variant="rectangle" height={180} withA11y={false} />
            </div>
          </BrowsePanel>
        </div>
      ) : null}
      <SessionPagePanel title="セッション">
        <SessionListSkeleton label="セッションを読み込み中" />
      </SessionPagePanel>
    </div>
  );
};
