import { FeedbackCategories, FeedbackStatuses } from '@/db/enum';

import type { FeedbackWithUser } from './interface';

type FeedbackStatus = FeedbackWithUser['status'];

const VOTING_CLOSED_STATUSES: readonly FeedbackStatus[] = [
  'DONE',
  'WONT_FIX',
  'DUPLICATE',
];

/** 投票と取り消しを受け付ける状態か。DB のトリガー `guard_feedback_votes` と同じ範囲にする */
export const isVotingOpen = (status: FeedbackStatus): boolean =>
  !VOTING_CLOSED_STATUSES.includes(status);

/** カテゴリ値からラベルを取得 */
export const getCategoryLabel = (value: string): string => {
  const entry = Object.values(FeedbackCategories).find(
    (c) => c.value === value,
  );
  return entry?.label ?? value;
};

/** ステータス値からラベルを取得 */
export const getStatusLabel = (value: string): string => {
  const entry = Object.values(FeedbackStatuses).find((s) => s.value === value);
  return entry?.label ?? value;
};
