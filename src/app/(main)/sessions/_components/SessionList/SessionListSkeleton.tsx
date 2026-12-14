import * as styles from './styles';

import { SessionCardSkeleton } from '@/components/blocks/SessionCard';
import { SkeletonStatus } from '@/components/elements/skeleton';

const DEFAULT_CARD_COUNT = 4;

type SessionListSkeletonProps = {
  label: string;
  count?: number;
};

/** 一覧のグリッドを保ち、読み込み状態を一覧単位で伝える。 */
export const SessionListSkeleton = ({
  label,
  count = DEFAULT_CARD_COUNT,
}: SessionListSkeletonProps) => (
  <SkeletonStatus label={label} className={styles.list_container}>
    <div className={styles.list_grid}>
      {Array.from({ length: count }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 識別子を持たない固定件数のプレースホルダー
        <SessionCardSkeleton key={index} hasAction />
      ))}
    </div>
  </SkeletonStatus>
);
