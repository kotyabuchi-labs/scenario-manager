import { getCategoryLabel, getStatusLabel } from '../../helpers';
import { ALL_STATUSES, DEFAULT_STATUSES } from '../../searchParams';

import type { FeedbackSortOption } from '../../interface';
import type { FilterParams } from '../../searchParams';

export const FEEDBACK_SORT_LABELS = {
  votes: '投票数順',
  newest: '新着順',
  comments: 'コメント数順',
} satisfies Record<FeedbackSortOption, string>;

type FeedbackListFilters = FilterParams & { sort: FeedbackSortOption };

const formatStatusSummary = (statuses: FilterParams['statuses']) => {
  if (statuses.length === 0) return '状態の選択なし';
  if (ALL_STATUSES.every((status) => statuses.includes(status))) {
    return 'すべての状態';
  }
  if (
    statuses.length === DEFAULT_STATUSES.length &&
    DEFAULT_STATUSES.every((status) => statuses.includes(status))
  ) {
    return '未完了';
  }
  return ALL_STATUSES.filter((status) => statuses.includes(status))
    .map(getStatusLabel)
    .join('・');
};

/** 詳細の左に、一覧で適用している条件を表示する。 */
export const formatFilterSummary = ({
  category,
  statuses,
  q,
  mine,
  sort,
}: FeedbackListFilters) =>
  [
    category ? getCategoryLabel(category) : 'すべて',
    formatStatusSummary(statuses),
    q.trim(),
    mine ? '自分の投稿だけ' : '',
    FEEDBACK_SORT_LABELS[sort],
  ]
    .filter(Boolean)
    .join(' / ');
