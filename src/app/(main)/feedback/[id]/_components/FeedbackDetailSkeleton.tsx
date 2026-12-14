import { PROGRESS_STATUSES } from '../viewModel';
import * as commentStyles from './commentStyles';
import * as progressStyles from './StatusProgress/styles';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Card } from '@/components/elements/card/card';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

/** フィードバックの投稿、コメント、対応状況の位置を読み込み中も保つ。 */
export const FeedbackDetailSkeleton = () => (
  <SkeletonStatus label="フィードバックの詳細を読み込み中">
    <BrowsePanel layout="detail" detailLayout="withIntro">
      <article>
        <div className={styles.detail_intro}>
          <div className={styles.detail_back}>
            <Skeleton
              variant="rectangle"
              width={88}
              height="var(--sizes-control-sm)"
              withA11y={false}
            />
          </div>
          <header className={styles.detailHeader}>
            <Skeleton
              variant="rectangle"
              width={80}
              height={96}
              withA11y={false}
            />
            <div className={styles.detailHeader_copy}>
              <div className={styles.detailHeader_badges}>
                <Skeleton
                  variant="circle"
                  width={64}
                  height={24}
                  withA11y={false}
                />
                <Skeleton
                  variant="circle"
                  width={76}
                  height={24}
                  withA11y={false}
                />
              </div>
              <Skeleton width="85%" height={36} withA11y={false} />
              <div className={styles.detailHeader_metadata}>
                <Skeleton width={56} height={20} withA11y={false} />
                <Skeleton width={72} height={20} withA11y={false} />
                <Skeleton width={92} height={20} withA11y={false} />
              </div>
            </div>
          </header>
          <div className={styles.actionSection}>
            <Skeleton
              variant="rectangle"
              width={72}
              height="var(--sizes-control-sm)"
              withA11y={false}
            />
            <Skeleton
              variant="rectangle"
              width={72}
              height="var(--sizes-control-sm)"
              withA11y={false}
            />
          </div>
        </div>
        <div className={styles.detail_body} data-browse-panel-detail-body>
          <div className={styles.detail_description}>
            <Skeleton lines={3} withA11y={false} />
          </div>
          <section className={commentStyles.commentSection}>
            <div className={commentStyles.commentSection_header}>
              <Skeleton width={80} height={24} withA11y={false} />
              <Skeleton
                variant="circle"
                width={32}
                height={20}
                withA11y={false}
              />
            </div>
            <ol className={commentStyles.commentList}>
              <Card asChild padding="md" radius="md">
                <li>
                  <div className={commentStyles.commentCard_inner}>
                    <Skeleton
                      variant="circle"
                      width={32}
                      height={32}
                      withA11y={false}
                    />
                    <div className={commentStyles.commentSkeleton_body}>
                      <div className={commentStyles.commentCard_header}>
                        <Skeleton width={64} height={20} withA11y={false} />
                        <Skeleton width={56} height={16} withA11y={false} />
                      </div>
                      <Skeleton lines={2} withA11y={false} />
                    </div>
                  </div>
                </li>
              </Card>
            </ol>
            <Card padding="md" radius="md">
              <div className={commentStyles.commentForm}>
                <Skeleton variant="rectangle" height={80} withA11y={false} />
                <Skeleton
                  variant="rectangle"
                  width={104}
                  height="var(--sizes-control-md)"
                  className={commentStyles.commentSkeleton_submit}
                  withA11y={false}
                />
              </div>
            </Card>
          </section>
        </div>
        <div className={styles.detail_aside} data-browse-panel-detail-aside>
          <Card padding="lg" className={progressStyles.progress_section}>
            <Skeleton width={96} height={24} withA11y={false} />
            <ol className={progressStyles.progress_steps}>
              {PROGRESS_STATUSES.map((status) => (
                <li key={status} className={progressStyles.progress_step}>
                  <div className={progressStyles.progress_track}>
                    <Skeleton
                      variant="circle"
                      width={20}
                      height={20}
                      withA11y={false}
                    />
                  </div>
                  <div className={progressStyles.progress_stepContent}>
                    <Skeleton width={80} height={20} withA11y={false} />
                    <Skeleton width={48} height={18} withA11y={false} />
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </article>
    </BrowsePanel>
  </SkeletonStatus>
);
