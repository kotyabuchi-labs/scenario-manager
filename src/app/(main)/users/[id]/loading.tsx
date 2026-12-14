import * as panelStyles from './_components/styles';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import {
  PlayHistoryList,
  PlayHistoryMonths,
  PlayHistoryRowSkeleton,
} from '@/components/blocks/PlayHistoryRow';
import { ReviewCardSkeleton } from '@/components/blocks/ReviewCard';
import { SessionCardSkeleton } from '@/components/blocks/SessionCard';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

export default function UserProfileLoading() {
  return (
    <SkeletonStatus
      label="公開プロフィールを読み込み中"
      className={styles.userDetailShell}
    >
      <div className={styles.userDetailGrid}>
        <BrowsePanel layout="list">
          <div className={panelStyles.profile_body}>
            <div className={panelStyles.profile_identity}>
              <Skeleton variant="circle" width={100} withA11y={false} />
              <Skeleton width="45%" height={24} withA11y={false} />
              <Skeleton width="35%" withA11y={false} />
            </div>
            <Skeleton lines={3} withA11y={false} />
            <div className={panelStyles.profile_stats}>
              {['gm', 'pl', 'reviews'].map((stat) => (
                <div key={stat} className={panelStyles.profile_stat}>
                  <Skeleton width="70%" height={32} withA11y={false} />
                </div>
              ))}
            </div>
            <Skeleton width="70%" withA11y={false} />
            <Skeleton width="85%" withA11y={false} />
          </div>
        </BrowsePanel>
        <div className={styles.detailViewport}>
          <BrowsePanel layout="detail" detailLayout="withToc">
            <div
              data-browse-panel-detail-toc
              className={panelStyles.loading_toc}
            >
              <Skeleton
                variant="rectangle"
                width={72}
                height={36}
                withA11y={false}
              />
            </div>
            <article className={panelStyles.detail_article}>
              <div className={panelStyles.section}>
                <Skeleton width={144} height={24} withA11y={false} />
                <div className={panelStyles.recruitments_grid}>
                  <SessionCardSkeleton hasDescription />
                  <SessionCardSkeleton hasDescription />
                </div>
              </div>
              <div className={panelStyles.section}>
                <Skeleton width={168} height={24} withA11y={false} />
                <Skeleton width={96} withA11y={false} />
                <PlayHistoryMonths>
                  <PlayHistoryList>
                    {['first', 'second', 'third'].map((row) => (
                      <PlayHistoryRowSkeleton key={row} />
                    ))}
                  </PlayHistoryList>
                </PlayHistoryMonths>
              </div>
              <div className={panelStyles.section}>
                <Skeleton width={128} height={24} withA11y={false} />
                <ReviewCardSkeleton />
              </div>
            </article>
            <div
              data-browse-panel-detail-aside
              className={panelStyles.detail_aside}
            >
              <Skeleton lines={3} width="80%" withA11y={false} />
            </div>
          </BrowsePanel>
        </div>
      </div>
    </SkeletonStatus>
  );
}
