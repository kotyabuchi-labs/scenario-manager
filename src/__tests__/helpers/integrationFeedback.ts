import { isNil } from 'ramda';

import { createIntegrationAdminClient } from './integrationFixture';

import type { NotificationIntegrationFixture } from './integrationFixture';

/** fixture が作った投稿の ID。 */
export const feedbackIdOf = ({
  feedback,
}: Pick<NotificationIntegrationFixture, 'feedback'>) => {
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  return feedback.feedbackId;
};

/** 残った行・増えた行を見落とさないよう、RLS を通さずに投稿とその子の行をすべて読む。 */
export const readFeedbackRows = async (feedbackId: string) => {
  const admin = createIntegrationAdminClient();
  const [feedbacks, votes, comments, history] = await Promise.all([
    admin.from('feedbacks').select('*').eq('feedback_id', feedbackId),
    admin
      .from('feedback_votes')
      .select('*')
      .eq('feedback_id', feedbackId)
      .order('user_id'),
    admin
      .from('feedback_comments')
      .select('*')
      .eq('feedback_id', feedbackId)
      .order('created_at'),
    admin
      .from('feedback_status_history')
      .select('*')
      .eq('feedback_id', feedbackId)
      .order('changed_at'),
  ]);
  if (
    isNil(feedbacks.data) ||
    isNil(votes.data) ||
    isNil(comments.data) ||
    isNil(history.data)
  )
    throw new Error('投稿とその子の行を読み取れませんでした');
  return {
    feedbacks: feedbacks.data,
    votes: votes.data,
    comments: comments.data,
    history: history.data,
  };
};
