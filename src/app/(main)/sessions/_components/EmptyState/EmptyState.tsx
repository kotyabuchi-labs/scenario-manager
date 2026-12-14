import {
  CalendarX,
  ClockCounterClockwise,
  MagnifyingGlass,
} from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

type EmptyStateProps = {
  type: 'upcoming' | 'history';
};

export const EmptyState = ({ type }: EmptyStateProps) => {
  if (type === 'upcoming') {
    return (
      <div className={styles.emptyState}>
        <CalendarX className={styles.emptyState_icon} />
        <p className={styles.emptyState_title}>
          参加予定のセッションはありません
        </p>
        <p className={styles.emptyState_subtitle}>
          公開卓を探して参加してみましょう
        </p>
        <Button status="primary" asChild>
          <Link href="/recruitments">
            <MagnifyingGlass size={16} aria-hidden="true" />
            公開卓を探す
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.emptyState}>
      <ClockCounterClockwise className={styles.emptyState_icon} />
      <p className={styles.emptyState_title}>参加履歴はまだありません</p>
      <p className={styles.emptyState_subtitle}>
        セッションに参加すると、ここに履歴が表示されます
      </p>
      <Button status="primary" asChild>
        <Link href="/recruitments">
          <MagnifyingGlass size={16} aria-hidden="true" />
          公開卓を探す
        </Link>
      </Button>
    </div>
  );
};
