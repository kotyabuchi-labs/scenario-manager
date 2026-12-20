import { createFeedbackCleanupFixture, feedback } from './feedbackCleanup';
import { session, user } from './fixtureCleanup';

/** 別のcaseの利用者。所有IDに無いので、これが受け手の通知は消さない。 */
export const foreignUserId = '01J00000000000000000000999';

export const sessionNotification = {
  kind: 'notifications',
  id: '22222222-2222-4222-8222-222222222221',
  recipientId: user.id,
  actorId: null,
} as const;
export const feedbackNotification = {
  kind: 'notifications',
  id: '22222222-2222-4222-8222-222222222222',
  recipientId: user.id,
  actorId: null,
} as const;

/** 所有のセッションとフィードバックに、所有の利用者あての通知が1件ずつある状態。 */
export const createNotificationCleanupFixture = () => {
  const value = createFeedbackCleanupFixture();
  value.rows.set('notifications', [
    {
      notification_id: sessionNotification.id,
      recipient_id: user.id,
      actor_id: null,
      session_id: session.id,
      feedback_id: null,
    },
    {
      notification_id: feedbackNotification.id,
      recipient_id: user.id,
      actor_id: null,
      session_id: null,
      feedback_id: feedback.id,
    },
  ]);
  return value;
};
