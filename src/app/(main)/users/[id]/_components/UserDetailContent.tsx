'use client';

import { useRef } from 'react';

import { userDetailSections } from '../sections';
import * as pageStyles from '../styles';
import { HostedRecruitmentsSection } from './HostedRecruitmentsSection';
import { PlayHistorySection } from './PlayHistorySection';
import * as styles from './styles';
import { UserProfilePanel } from './UserProfilePanel';
import { UserReviewsSection } from './UserReviewsSection';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { BrowsePanelToc } from '@/components/blocks/BrowsePanel/BrowsePanelToc';
import { SectionToc } from '@/components/blocks/SectionToc';

import type { UserViewModel } from '../viewModel';

type UserDetailContentProps = { viewModel: UserViewModel };

const sections = Object.values(userDetailSections);

/** 公開プロフィールと活動の詳細を、画面幅に応じた目次とともに表示する。 */
export const UserDetailContent = ({ viewModel }: UserDetailContentProps) => {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const {
    user,
    isOwnProfile,
    follow,
    memberSince,
    lastLoginDate,
    playStats,
    reviewCount,
    hostedRecruitments,
    playHistory,
    reviews,
  } = viewModel;

  return (
    <div className={pageStyles.userDetailShell}>
      <div className={pageStyles.userDetailGrid}>
        <UserProfilePanel
          user={user}
          isOwnProfile={isOwnProfile}
          follow={follow}
          memberSince={memberSince}
          lastLoginDate={lastLoginDate}
          playStats={playStats}
          reviewCount={reviewCount}
          titleRef={titleRef}
        />
        <div className={pageStyles.detailViewport}>
          <BrowsePanel layout="detail" detailLayout="withToc">
            <BrowsePanelToc sections={sections} titleRef={titleRef} />
            <article className={styles.detail_article}>
              <HostedRecruitmentsSection
                hostedRecruitments={hostedRecruitments}
              />
              <PlayHistorySection playHistory={playHistory} />
              <UserReviewsSection reviews={reviews} reviewCount={reviewCount} />
            </article>
            <aside
              data-browse-panel-detail-aside
              className={styles.detail_aside}
            >
              <SectionToc sections={sections} appearance="rows" />
            </aside>
          </BrowsePanel>
        </div>
      </div>
    </div>
  );
};
