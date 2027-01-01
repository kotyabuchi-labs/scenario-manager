import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import { createCommentAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  feedbackIdOf,
  readFeedbackRows,
} from '@/__tests__/helpers/integrationFeedback';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { ok } from '@/types/result';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const TARGET = 'action:src/app/(main)/feedback/actions.ts#createCommentAction';
const FEEDBACK = { feedback: { status: 'NEW' } } as const;
const CONTENT = 'あ'.repeat(1000);

/** 投稿とそのコメントを読む。運営だけが読む列も比べるので、列の権限を通さない。 */
const snapshot = async (fixture: NotificationIntegrationFixture) => {
  const feedbackId = feedbackIdOf(fixture);
  const client = createIntegrationAdminClient();
  const [row, comments] = await Promise.all([
    client.from('feedbacks').select('*').eq('feedback_id', feedbackId).single(),
    client.from('feedback_comments').select('*').eq('feedback_id', feedbackId),
  ]);
  if (
    !isNil(row.error) ||
    isNil(row.data) ||
    !isNil(comments.error) ||
    isNil(comments.data)
  )
    throw new Error('フィードバックの観測に失敗しました');
  return { feedback: row.data, comments: comments.data };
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
            const commentId = ulid();
            const sendAs = (actor: 'outsider' | 'moderator') =>
              withIntegrationRequest(
                fixture.actors[actor],
                fixture.journal.ownerTag,
                () => createCommentAction(feedbackId, CONTENT, commentId),
              );
            const initial = await snapshot(fixture);
            expect(await sendAs(variant)).toEqual(ok(undefined));
            // 応答が途切れて同じ ID で送り直しても、コメントは増えない
            expect(await sendAs(variant)).toEqual(ok(undefined));
            // ほかの利用者のコメントと ID が重なったら、成功とせず、振り直せるように知らせる
            expect(
              await sendAs(variant === 'outsider' ? 'moderator' : 'outsider'),
            ).toMatchObject({ success: false, error: { isIdTaken: true } });

            expect(await snapshot(fixture)).toEqual({
              feedback: {
                ...initial.feedback,
                comment_count: initial.feedback.comment_count + 1,
              },
              comments: [
                {
                  comment_id: commentId,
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
            () => createCommentAction(feedbackIdOf(fixture), CONTENT, ulid()),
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
              () => createCommentAction(feedbackIdOf(fixture), content, ulid()),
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

  test(
    'コメントが増えても減っても、投稿のコメント数はコメントの件数と同じになる',
    {
      meta: {
        ledger: {
          caseId: 'feedback-comment-count',
          variant: 'count',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const readCounts = async () => {
            const { feedbacks, comments } = await readFeedbackRows(feedbackId);
            return {
              count: feedbacks[0]?.comment_count,
              rows: comments.length,
            };
          };
          expect(await readCounts()).toEqual({ count: 0, rows: 0 });

          for (const [index, actor] of (
            ['outsider', 'moderator', 'outsider'] as const
          ).entries()) {
            const result = await withIntegrationRequest(
              fixture.actors[actor],
              fixture.journal.ownerTag,
              () => createCommentAction(feedbackId, `${index + 1}件目`, ulid()),
            );
            expect(result.success).toBe(true);
            expect(await readCounts()).toEqual({
              count: index + 1,
              rows: index + 1,
            });
          }

          // 利用者はコメントを消せないので、管理用の接続で1件ずつ消す
          const { comments } = await readFeedbackRows(feedbackId);
          for (const [index, { comment_id: commentId }] of comments.entries()) {
            const { error } = await createIntegrationAdminClient()
              .from('feedback_comments')
              .delete()
              .eq('comment_id', commentId);
            expect(error).toBeNull();
            const rest = comments.length - index - 1;
            expect(await readCounts()).toEqual({ count: rest, rows: rest });
          }

          // 件数が実際より少なく記録されていても、コメントを消して0未満にならない
          const last = await withIntegrationRequest(
            fixture.actors.outsider,
            fixture.journal.ownerTag,
            () => createCommentAction(feedbackId, '最後の1件', ulid()),
          );
          expect(last.success).toBe(true);
          const admin = createIntegrationAdminClient();
          const lowered = await admin
            .from('feedbacks')
            .update({ comment_count: 0 })
            .eq('feedback_id', feedbackId);
          expect(lowered.error).toBeNull();
          const removed = await admin
            .from('feedback_comments')
            .delete()
            .eq('feedback_id', feedbackId);
          expect(removed.error).toBeNull();
          expect(await readCounts()).toEqual({ count: 0, rows: 0 });
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
        FEEDBACK,
      );
    },
  );

  for (const variant of ['creator-only', 'outsider'] as const) {
    test(
      `${variant}は、DB を直接呼んでも運営のコメントを作れない`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-comment-official-deny',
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
            const before = await readFeedbackRows(feedbackId);
            const { client, identity } = fixture.actors[variant];

            const { error } = await client.from('feedback_comments').insert({
              comment_id: ulid(),
              feedback_id: feedbackId,
              user_id: identity.appUserId,
              content: '運営からのお知らせです',
              is_official: true,
            });

            expect(error?.code).toBe('42501');
            expect(await readFeedbackRows(feedbackId)).toEqual(before);
            completeIntegrationCheck(evidence, TARGET, 'rls');
          },
          FEEDBACK,
        );
      },
    );
  }

  test(
    'DB を直接呼んでも同時に送っても、直近1時間に作れるコメントは20件までで、運営は上限にかからない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-comment-limit',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const { outsider, moderator } = fixture.actors;
          const buildComments = (userId: string, count: number) =>
            Array.from({ length: count }, () => ({
              comment_id: ulid(),
              feedback_id: feedbackId,
              user_id: userId,
              content: '同じ要望があります',
            }));
          const insert = ({ client, identity }: typeof outsider, count = 1) =>
            client
              .from('feedback_comments')
              .insert(buildComments(identity.appUserId, count));
          const countOf = async ({ identity }: typeof outsider) =>
            (await readFeedbackRows(feedbackId)).comments.filter(
              ({ user_id }) => user_id === identity.appUserId,
            ).length;
          const seed = async (count: number, minutesAgo: number) => {
            const createdAt = new Date(Date.now() - minutesAgo * 60 * 1000);
            const { error } = await createIntegrationAdminClient()
              .from('feedback_comments')
              .insert(
                buildComments(outsider.identity.appUserId, count).map(
                  (comment) => ({
                    ...comment,
                    created_at: createdAt.toISOString(),
                  }),
                ),
              );
            expect(error).toBeNull();
          };

          // 1時間より前の20件は数えない
          await seed(20, 65);
          await seed(18, 55);

          const bulk = await insert(outsider, 3);
          expect(bulk.error?.code).toBe('PT429');
          expect(await countOf(outsider)).toBe(38);

          // 書いた日時は送る側で決められない
          const [comment] = buildComments(outsider.identity.appUserId, 1);
          const dated = await outsider.client.from('feedback_comments').insert({
            ...comment,
            created_at: '2026-01-01T00:00:00Z',
          } as never);
          expect(dated.error?.code).toBe('42501');

          const together = await Promise.all(
            Array.from({ length: 5 }, () => insert(outsider)),
          );
          expect(
            together.map(({ error }) => error?.code ?? 'saved').toSorted(),
          ).toEqual(['PT429', 'PT429', 'PT429', 'saved', 'saved']);
          expect(await countOf(outsider)).toBe(40);

          expect((await insert(moderator, 21)).error).toBeNull();
          expect(await countOf(moderator)).toBe(21);
          completeIntegrationCheck(evidence, TARGET, 'rls');
        },
        FEEDBACK,
      );
    },
  );
});
