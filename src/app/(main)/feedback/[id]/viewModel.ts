import { withUtcOffsetFallback } from '@/lib/sessionSchedule';

import type { FeedbackDetail } from '../interface';

export const PROGRESS_STATUSES = [
  'NEW',
  'TRIAGED',
  'PLANNED',
  'IN_PROGRESS',
  'DONE',
] as const;

type StatusProgressStep = {
  status: (typeof PROGRESS_STATUSES)[number];
  state: 'reached' | 'current' | 'upcoming';
  changedAt: string | null;
};

type StatusProgressModel =
  | { kind: 'steps'; steps: readonly StatusProgressStep[] }
  | {
      kind: 'closed';
      status: 'WONT_FIX' | 'DUPLICATE';
      changedAt: string | null;
      mergedIntoId: string | null;
    };

/** 日付の昇順で取得した履歴から、各段階に最後に到達した日を組み立てる。 */
export const buildStatusProgress = ({
  status,
  statusHistory,
  createdAt,
  mergedIntoId,
}: Pick<
  FeedbackDetail,
  'status' | 'statusHistory' | 'createdAt' | 'mergedIntoId'
>): StatusProgressModel => {
  const lastDates = new Map(
    statusHistory.map(({ status, changedAt }) => [status, changedAt]),
  );

  if (status === 'WONT_FIX' || status === 'DUPLICATE') {
    return {
      kind: 'closed',
      status,
      changedAt: lastDates.get(status) ?? null,
      mergedIntoId: status === 'DUPLICATE' ? mergedIntoId : null,
    };
  }

  const currentIndex = PROGRESS_STATUSES.indexOf(status);
  return {
    kind: 'steps',
    steps: PROGRESS_STATUSES.map((status, index): StatusProgressStep => {
      if (index > currentIndex) {
        return { status, state: 'upcoming', changedAt: null };
      }

      return {
        status,
        state: index === currentIndex ? 'current' : 'reached',
        changedAt:
          status === 'NEW'
            ? withUtcOffsetFallback(createdAt)
            : (lastDates.get(status) ?? null),
      };
    }),
  };
};

export type { StatusProgressModel };
