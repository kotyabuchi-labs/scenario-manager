import * as categoryStyles from './_components/NotificationCategories/styles';
import { categoryChecks } from './_components/NotificationCategoryChecks/styles';
import * as contentStyles from './_components/NotificationsContent/styles';
import {
  loading_row,
  loading_rowBody,
  notificationsGrid,
  notificationsShell,
} from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { PlayHistoryList } from '@/components/blocks/PlayHistoryRow';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

const SKELETON_ROWS = ['first', 'second', 'third'];

export default function NotificationsLoading() {
  return (
    <SkeletonStatus label="通知を読み込み中" className={notificationsShell}>
      <div className={notificationsGrid}>
        <BrowsePanel>
          <div className={categoryStyles.categories_body}>
            <Skeleton width={120} height={24} withA11y={false} />
            {['all', 'session', 'feedback'].map((category) => (
              <Skeleton
                key={category}
                variant="rectangle"
                height={48}
                withA11y={false}
              />
            ))}
          </div>
        </BrowsePanel>
        <BrowsePanel layout="list">
          <div className={contentStyles.main_body}>
            <Skeleton width={160} height={32} withA11y={false} />
            <div className={categoryChecks}>
              <Skeleton
                variant="rectangle"
                width={240}
                height={40}
                withA11y={false}
              />
            </div>
            <Skeleton width={56} withA11y={false} />
            <PlayHistoryList>
              {SKELETON_ROWS.map((row) => (
                <li key={row} className={loading_row}>
                  <Skeleton variant="circle" width={36} withA11y={false} />
                  <div className={loading_rowBody}>
                    <Skeleton width={72} withA11y={false} />
                    <Skeleton width="70%" withA11y={false} />
                  </div>
                </li>
              ))}
            </PlayHistoryList>
          </div>
        </BrowsePanel>
      </div>
    </SkeletonStatus>
  );
}
