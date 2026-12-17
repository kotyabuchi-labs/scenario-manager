import {
  CalendarX,
  ClockCounterClockwise,
  MagnifyingGlass,
} from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { EmptyState as EmptyStateBlock } from '@/components/blocks/EmptyState';
import { Button } from '@/components/elements/button/button';

type EmptyStateProps = {
  type: 'upcoming' | 'history';
};

const CONTENT = {
  upcoming: {
    icon: <CalendarX />,
    title: '参加予定のセッションはありません',
    description: '公開卓を探して参加してみましょう',
  },
  history: {
    icon: <ClockCounterClockwise />,
    title: '参加履歴はまだありません',
    description: 'セッションに参加すると、ここに履歴が表示されます',
  },
} as const;

/** セッションの一覧（予定・履歴）が空のときの表示。公開卓を探す操作を添える。 */
export const EmptyState = ({ type }: EmptyStateProps) => (
  <EmptyStateBlock {...CONTENT[type]}>
    <Button status="primary" asChild>
      <Link href="/recruitments">
        <MagnifyingGlass size={16} aria-hidden="true" />
        公開卓を探す
      </Link>
    </Button>
  </EmptyStateBlock>
);
