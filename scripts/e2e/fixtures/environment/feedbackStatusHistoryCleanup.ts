import { createFeedbackCleanupFixture, feedback } from './feedbackCleanup';
import { user } from './fixtureCleanup';

/** 別のcaseのフィードバック。所有IDに無いので、この履歴は消さない。 */
export const foreignFeedbackId = '01J00000000000000000000998';

export const statusHistory = {
  kind: 'feedback_status_history',
  feedbackId: feedback.id,
  changedAt: '2026-12-13T06:02:21.123456+00:00',
  changedBy: user.id,
} as const;

/** 所有のフィードバックの状態を、所有の利用者が1回変えた状態。 */
export const createStatusHistoryCleanupFixture = () => {
  const value = createFeedbackCleanupFixture(true);
  value.rows.set('feedback_status_history', [
    {
      feedback_id: feedback.id,
      status: 'IN_PROGRESS',
      changed_at: statusHistory.changedAt,
      changed_by: user.id,
    },
  ]);
  return value;
};
