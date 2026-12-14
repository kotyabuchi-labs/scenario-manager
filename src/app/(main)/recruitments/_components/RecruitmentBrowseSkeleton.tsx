'use client';

import { useId } from 'react';

import { SessionPagePanel } from '../../sessions/_components/SessionPagePanel';
import { RECRUITMENT_PAGE_HEADING } from './RecruitmentBrowse/recruitmentPageHeading';
import * as browseStyles from './RecruitmentBrowse/styles';
import * as filterStyles from './RecruitmentFilters/styles';
import { RecruitmentListSkeleton } from './RecruitmentListSkeleton';

import {
  BrowsePanel,
  BrowsePanelHeader,
  browseCompactBackLink,
} from '@/components/blocks/BrowsePanel';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';
import { Skeleton } from '@/components/elements/skeleton';

export const RecruitmentBrowseSkeleton = () => {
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
            title={RECRUITMENT_PAGE_HEADING.title}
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
        <RecruitmentListSkeleton compact />
      </BrowsePanel>
    );
  }

  return (
    <div className={browseStyles.browse_layout}>
      {isWide !== false ? (
        <div className={browseStyles.browse_filterColumn} aria-hidden="true">
          <BrowsePanel layout="filter">
            <div className={filterStyles.stack}>
              <Skeleton width={72} height={20} withA11y={false} />
              <Skeleton variant="rectangle" height={44} withA11y={false} />
              <div className={filterStyles.fieldset}>
                <Skeleton width={40} height={18} withA11y={false} />
                <Skeleton variant="rectangle" height={44} withA11y={false} />
                <Skeleton variant="rectangle" height={44} withA11y={false} />
              </div>
              <div className={filterStyles.fieldset}>
                <Skeleton width={96} height={18} withA11y={false} />
                <div className={filterStyles.systems}>
                  <Skeleton
                    variant="circle"
                    width={100}
                    height={28}
                    withA11y={false}
                  />
                  <Skeleton
                    variant="circle"
                    width={84}
                    height={28}
                    withA11y={false}
                  />
                </div>
              </div>
              <div className={filterStyles.fieldset}>
                <Skeleton width={48} height={18} withA11y={false} />
                <Skeleton variant="rectangle" height={40} withA11y={false} />
                <Skeleton variant="rectangle" height={40} withA11y={false} />
              </div>
            </div>
          </BrowsePanel>
        </div>
      ) : null}
      <SessionPagePanel
        title={RECRUITMENT_PAGE_HEADING.title}
        description={RECRUITMENT_PAGE_HEADING.description}
        headingAction={
          <div className={browseStyles.browse_narrowOnly} aria-hidden="true">
            <Skeleton
              variant="rectangle"
              width={114}
              height={40}
              withA11y={false}
            />
          </div>
        }
      >
        <RecruitmentListSkeleton />
      </SessionPagePanel>
    </div>
  );
};
