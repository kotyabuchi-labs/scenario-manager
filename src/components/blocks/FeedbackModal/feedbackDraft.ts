import { isNil } from 'ramda';
import { z } from 'zod';

import { type FeedbackFormValues, feedbackTextSchema } from './schema';

/** ログインし直したあとに戻す入力。画像と選んだ要素は残せないので、付けていたことだけを残す。 */
const feedbackDraftSchema = z.object({
  values: feedbackTextSchema,
  hadAttachment: z.boolean(),
});

export type FeedbackDraft = z.infer<typeof feedbackDraftSchema>;

export const parseFeedbackDraft = (value: unknown) =>
  feedbackDraftSchema.safeParse(value).data;

export const createFeedbackDraft = ({
  screenshot,
  element,
  ...values
}: FeedbackFormValues): FeedbackDraft => ({
  values,
  hadAttachment: !isNil(screenshot) || !isNil(element),
});

export const getFeedbackDraftNote = ({ hadAttachment }: FeedbackDraft) =>
  hadAttachment ? '画像と要素は、もう一度付けてください' : undefined;
