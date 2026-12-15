import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { describe, expect, test, vi } from 'vitest';

import { createCommentAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withNotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const TARGET = 'action:src/app/(main)/feedback/actions.ts#createCommentAction';
const FEEDBACK = { feedback: { status: 'NEW' } } as const;
const CONTENT = 'あ'.repeat(1000);

/** 投稿者のJWTで、投稿とそのコメントを読む。 */
const snapshot = async ({
  actors,
  feedback,
}: NotificationIntegrationFixture) => {
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  const { client } = actors['creator-only'];
  const [row, comments] = await Promise.all([
    client
      .from('feedbacks')
      .select('*')
      .eq('feedback_id', feedback.feedbackId)
      .single(),
    client
      .from('feedback_comments')
      .select('*')
      .eq('feedback_id', feedback.feedbackId),
  ]);
  if (
    !isNil(row.error) ||
    isNil(row.data) ||
    !isNil(comments.error) ||
    isNil(comments.data)
  )
    throw new Error('利用者JWTによるフィードバックの観測に失敗しました');
  return { feedback: row.data, comments: comments.data };
};

const feedbackIdOf = ({ feedback }: NotificationIntegrationFixture) => {
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  return feedback.feedbackId;
};

const created = [
  { variant: 'outsider', isOfficial: false },
  { variant: 'moderator', isOfficial: true },
] as const;

const invalid = [
  {
    variant: 'blank',
    title: '空白だけのコメント',
    content: '   ',
    message: 'コメントを入力してください',
  },
  {
    variant: 'too-long',
    title: '1001文字のコメント',
    content: `${CONTENT}あ`,
    message: 'コメントは1000文字以内で入力してください',
  },
] as const;

describe.sequential('コメントの作成Actionの利用者JWT境界', () => {
  for (const { variant, isOfficial } of created) {
    test(
      `${variant}が1000文字のコメントを付けると、${isOfficial ? '公式の' : '公式ではない'}コメントとして保存される`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-comment-create',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor: variant }],
          async (fixture, evidence) => {
            const feedbackId = feedbackIdOf(fixture);
            const initial = await snapshot(fixture);
            const result = await withIntegrationRequest(
              fixture.actors[variant],
              fixture.journal.ownerTag,
              () => createCommentAction(feedbackId, CONTENT),
            );
            expect(result.success).toBe(true);
            if (!result.success) throw new Error('正常Actionが拒否されました');

            expect(await snapshot(fixture)).toEqual({
              feedback: {
                ...initial.feedback,
                comment_count: initial.feedback.comment_count + 1,
                updated_at: expect.any(String),
              },
              comments: [
                {
                  comment_id: result.data.commentId,
                  feedback_id: feedbackId,
                  user_id: fixture.actors[variant].identity.appUserId,
                  content: CONTENT,
                  is_official: isOfficial,
                  created_at: expect.any(String),
                  updated_at: expect.any(String),
                },
              ],
            });
            expect(vi.mocked(revalidatePath).mock.calls).toEqual([
              [`/feedback/${feedbackId}`],
            ]);
            completeIntegrationCheck(evidence, TARGET, 'persist');
            completeIntegrationCheck(evidence, TARGET, 'authorization');
          },
          FEEDBACK,
        );
      },
    );
  }

  test(
    '未ログインのコメントを拒否し、投稿とコメントを保持する',
    {
      meta: {
        ledger: {
          caseId: 'feedback-comment-create-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        async (fixture, evidence) => {
          const initial = await snapshot(fixture);
          const result = await withIntegrationRequest(
            fixture.actors.anonymous,
            fixture.journal.ownerTag,
            () => createCommentAction(feedbackIdOf(fixture), CONTENT),
          );
          expect(result).toMatchObject({
            success: false,
            error: { message: 'ログインが必要です' },
          });
          expect(await snapshot(fixture)).toEqual(initial);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
        FEEDBACK,
      );
    },
  );

  for (const { variant, title, content, message } of invalid) {
    test(
      `${title}を拒否し、投稿とコメントを保持する`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-comment-create-invalid',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor: 'outsider' }],
          async (fixture, evidence) => {
            const initial = await snapshot(fixture);
            const result = await withIntegrationRequest(
              fixture.actors.outsider,
              fixture.journal.ownerTag,
              () => createCommentAction(feedbackIdOf(fixture), content),
            );
            expect(result).toMatchObject({
              success: false,
              error: { message },
            });
            expect(await snapshot(fixture)).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, TARGET, 'validation');
          },
          FEEDBACK,
        );
      },
    );
  }
});
