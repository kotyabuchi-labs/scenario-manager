import { BellSimple, Checks, Funnel } from '@phosphor-icons/react/ssr';

import { EmptyState } from '@/components/blocks/EmptyState';
import { Button } from '@/components/elements/button/button';

import type { NotificationViewMode } from '../../searchParams';

type NotificationsEmptyProps = {
  view: NotificationViewMode;
  /** 種類を1つ以上選んでいるか */
  isCategorySelected: boolean;
  onShowAll: () => void;
};

/** 絞り込んだ結果が空のときの表示（list.empty / list.empty-unread / list.filter-category-none）。未読だけのときは「すべて」へ移る操作を添える。 */
export const NotificationsEmpty = ({
  view,
  isCategorySelected,
  onShowAll,
}: NotificationsEmptyProps) =>
  !isCategorySelected ? (
    <EmptyState
      icon={<Funnel />}
      title="通知の種類が選ばれていません"
      description="見たい種類を1つ以上選んでください"
    />
  ) : view === 'unread' ? (
    <EmptyState
      icon={<Checks />}
      title="未読の通知はありません"
      description="読み終えた通知は「すべて」で見られます"
    >
      <Button type="button" variant="ghost" onClick={onShowAll}>
        すべての通知を見る
      </Button>
    </EmptyState>
  ) : (
    <EmptyState
      icon={<BellSimple />}
      title="通知はまだありません"
      description="セッションやフィードバックに動きがあると、ここに届きます"
    />
  );

export type { NotificationsEmptyProps };
