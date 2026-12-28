import { profileGrid, profileShell } from '../styles';
import * as styles from './_components/styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

export default function ChannelTemplatesLoading() {
  return (
    <SkeletonStatus label="チャンネル構成を読み込み中" className={profileShell}>
      <div className={profileGrid}>
        <BrowsePanel layout="list">
          <div className={styles.list}>
            <Skeleton width="40%" withA11y={false} />
            <Skeleton width="60%" height={24} withA11y={false} />
            <Skeleton lines={2} withA11y={false} />
            {['first', 'second', 'third'].map((item) => (
              <Skeleton
                key={item}
                variant="rectangle"
                height={60}
                withA11y={false}
              />
            ))}
          </div>
        </BrowsePanel>
        <div className={styles.pane({ isHiddenWhenNarrow: true })}>
          <BrowsePanel layout="list">
            <div className={styles.form}>
              <Skeleton width={240} height={28} withA11y={false} />
              <Skeleton variant="rectangle" height={48} withA11y={false} />
              <Skeleton variant="rectangle" height={320} withA11y={false} />
            </div>
          </BrowsePanel>
        </div>
      </div>
    </SkeletonStatus>
  );
}
