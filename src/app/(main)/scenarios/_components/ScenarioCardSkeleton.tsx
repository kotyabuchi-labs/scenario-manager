import * as styles from './styles';

import { Skeleton } from '@/components/elements/skeleton';

/**
 * ScenarioCard のスケルトン表示
 * 検索中のプレースホルダーとして使用
 */
export const ScenarioCardSkeleton = () => (
  <div className={styles.scenarioCard()} aria-hidden="true">
    {/* サムネイル */}
    <div className={styles.cardThumbnailSkeleton}>
      <Skeleton variant="rectangle" height="100%" withA11y={false} />
    </div>

    {/* コンテンツ */}
    <div className={styles.cardContent}>
      {/* タイトル */}
      <Skeleton width="75%" height={18} withA11y={false} />

      {/* メタ情報 */}
      <div className={styles.cardMeta}>
        <Skeleton width={70} height={14} withA11y={false} />
        <Skeleton width={50} height={14} withA11y={false} />
      </div>

      {/* タグ */}
      <div className={styles.cardTags}>
        <Skeleton width={52} height={24} withA11y={false} />
        <Skeleton width={44} height={24} withA11y={false} />
        <Skeleton width={60} height={24} withA11y={false} />
      </div>

      {/* 説明文 */}
      <Skeleton variant="text" lines={2} width="100%" withA11y={false} />
    </div>
  </div>
);
