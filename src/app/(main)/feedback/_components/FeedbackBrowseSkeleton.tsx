'use client';

import { useId } from 'react';

import { FEEDBACK_PAGE_HEADING } from './FeedbackBrowse/feedbackPageHeading';
import * as browseStyles from './FeedbackBrowse/styles';
import * as filterStyles from './FeedbackFilters/styles';
import { FeedbackListSkeleton } from './FeedbackListSkeleton';

import {
  BrowsePanel,
  BrowsePanelHeader,
  browseCompactBackLink,
  browseLayout,
  browseSideColumn,
} from '@/components/blocks/BrowsePanel';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { Skeleton } from '@/components/elements/skeleton';

export const FeedbackBrowseSkeleton = () => {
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
            title="フィードバック"
            layout="compact"
            backLink={
              <div className={browseCompactBackLink} aria-hidden="true">
                <Skeleton width={84} height={18} withA11y={false} />
              </div>
            }
            titleAddon={<Skeleton width={26} height={23} withA11y={false} />}
            actions={
              <div aria-hidden="true">
                <Skeleton
                  variant="rectangle"
                  width={114}
                  height={40}
                  withA11y={false}
                />
              </div>
            }
            summary={
              <div aria-hidden="true">
                <Skeleton width="72%" height={16} withA11y={false} />
              </div>
            }
          />
        }
      >
        <FeedbackListSkeleton compact />
      </BrowsePanel>
    );
  }

  return (
    <div className={browseLayout}>
      {isWide !== false ? (
        <div className={browseSideColumn} aria-hidden="true">
          <BrowsePanel layout="filter">
            <div className={filterStyles.stack}>
              <Skeleton width={72} height={20} withA11y={false} />
              <div className={filterStyles.fieldset}>
                <Skeleton width={40} height={18} withA11y={false} />
                <Skeleton variant="rectangle" height={176} withA11y={false} />
              </div>
              <div className={filterStyles.fieldset}>
                <Skeleton width={40} height={18} withA11y={false} />
                <Skeleton variant="rectangle" height={248} withA11y={false} />
              </div>
              <Skeleton width={124} height={22} withA11y={false} />
            </div>
          </BrowsePanel>
        </div>
      ) : null}
      <BrowsePanel layout="list" aria-labelledby={titleId}>
        <div className={browseStyles.content}>
          <BrowsePanelHeader
            id={titleId}
            level="h1"
            layout="list"
            {...FEEDBACK_PAGE_HEADING}
          />
          <div className={browseStyles.controls} aria-hidden="true">
            <div className={browseStyles.narrowOnly}>
              <Skeleton
                variant="rectangle"
                width={114}
                height={40}
                withA11y={false}
              />
            </div>
            <Skeleton
              variant="rectangle"
              width={232}
              height={48}
              withA11y={false}
            />
          </div>
          <div aria-hidden="true">
            <Skeleton variant="rectangle" height={50} withA11y={false} />
          </div>
          <FeedbackListSkeleton />
        </div>
      </BrowsePanel>
    </div>
  );
};
