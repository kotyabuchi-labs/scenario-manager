import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { describe, expect, test, vi } from 'vitest';

import { deleteFeedbackAction } from '../actions';

import {
  readElementsAsModerator,
  readOwnPosts,
  sendPostWithImages,
} from '@/__tests__/helpers/feedbackPosts';
import {
  failNextBucketOperation,
  storedObjects,
} from '@/__tests__/helpers/integrationBucket';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withNotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const TARGET = 'action:src/app/(main)/feedback/actions.ts#deleteFeedbackAction';

/** 投稿者のJWTで、fixture の投稿を読む。消えていれば空の配列。 */
const snapshot = async ({
  actors,
  feedback,
}: NotificationIntegrationFixture) => {
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  const result = await actors['creator-only'].client
    .from('feedbacks')
    .select('*')
    .eq('feedback_id', feedback.feedbackId);
  if (!isNil(result.error) || isNil(result.data))
    throw new Error('利用者JWTによるフィードバックの観測に失敗しました');
  return result.data;
};

const feedbackIdOf = ({ feedback }: NotificationIntegrationFixture) => {
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  return feedback.feedbackId;
};

const denied = [
  {
    variant: 'anonymous',
    kind: 'anonymous',
    status: 'NEW',
    message: 'ログインが必要です',
  },
  {
    variant: 'outsider',
    kind: 'outsider',
    status: 'NEW',
    message: '削除権限がありません',
  },
  {
    variant: 'moderator',
    kind: 'moderator',
    status: 'NEW',
    message: '削除権限がありません',
  },
  {
    variant: 'not-new',
    kind: 'creator-only',
    status: 'TRIAGED',
    message: '受付中のフィードバックのみ削除できます',
  },
] as const;

describe.sequential('フィードバックの削除Actionの利用者JWT境界', () => {
  test(
    '投稿者が受付中の投稿を消すと、投稿が無くなる',
    {
      meta: {
        ledger: {
          caseId: 'feedback-delete',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          expect(await snapshot(fixture)).toHaveLength(1);
          const result = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () => deleteFeedbackAction(feedbackIdOf(fixture)),
          );
          expect(result.success).toBe(true);

          expect(await snapshot(fixture)).toEqual([]);
          expect(vi.mocked(revalidatePath).mock.calls).toEqual([['/feedback']]);
          completeIntegrationCheck(evidence, TARGET, 'persist');
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
        { feedback: { status: 'NEW' } },
      );
    },
  );

  for (const { variant, kind, status, message } of denied) {
    test(
      `${variant}の削除を拒否し、投稿を保持する`,
      {
        meta: {
          ledger: { caseId: 'feedback-delete-deny', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor: kind }],
          async (fixture, evidence) => {
            const initial = await snapshot(fixture);
            expect(initial).toHaveLength(1);
            const result = await withIntegrationRequest(
              fixture.actors[kind],
              fixture.journal.ownerTag,
              () => deleteFeedbackAction(feedbackIdOf(fixture)),
            );
            expect(result).toMatchObject({
              success: false,
              error: { message },
            });
            expect(await snapshot(fixture)).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, TARGET, 'authorization');
          },
          { feedback: { status } },
        );
      },
    );
  }

  test(
    '画像と要素の付いた投稿を消すと、要素の行も、保存先の画像2枚も無くなる',
    {
      meta: {
        ledger: {
          caseId: 'feedback-delete-images',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { actors, journal } = fixture;
          const deleted = await sendPostWithImages(fixture);
          const kept = await sendPostWithImages(fixture);
          expect(storedObjects()).toHaveLength(4);

          const result = await withIntegrationRequest(
            actors['creator-only'],
            journal.ownerTag,
            () => deleteFeedbackAction(deleted.feedbackId),
          );

          expect(result.success).toBe(true);
          // 消した投稿の分だけが無くなり、ほかの投稿の分は残る
          expect(
            (await readOwnPosts(actors['creator-only'])).map(
              ({ feedback_id }) => feedback_id,
            ),
          ).toEqual([kept.feedbackId]);
          expect(
            (
              await readElementsAsModerator(actors, [
                deleted.feedbackId,
                kept.feedbackId,
              ])
            ).map(({ feedback_id }) => feedback_id),
          ).toEqual([kept.feedbackId]);
          expect(storedObjects().map(({ key }) => key)).toEqual(kept.imageKeys);
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
      );
    },
  );

  test(
    '保存先の画像を消せなければ投稿を残し、もう一度消すと投稿も画像も無くなる',
    {
      meta: {
        ledger: {
          caseId: 'feedback-delete-image-failed',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { actors, journal } = fixture;
          const { feedbackId } = await sendPostWithImages(fixture);
          const before = {
            posts: await readOwnPosts(actors['creator-only']),
            elements: await readElementsAsModerator(actors, [feedbackId]),
            images: storedObjects(),
          };
          expect(before.posts).toHaveLength(1);
          vi.mocked(revalidatePath).mockClear();
          const remove = () =>
            withIntegrationRequest(
              actors['creator-only'],
              journal.ownerTag,
              () => deleteFeedbackAction(feedbackId),
            );

          failNextBucketOperation('delete');
          expect((await remove()).success).toBe(false);
          expect({
            posts: await readOwnPosts(actors['creator-only']),
            elements: await readElementsAsModerator(actors, [feedbackId]),
            images: storedObjects(),
          }).toEqual(before);
          expect(revalidatePath).not.toHaveBeenCalled();

          expect((await remove()).success).toBe(true);
          expect(await readOwnPosts(actors['creator-only'])).toEqual([]);
          expect(await readElementsAsModerator(actors, [feedbackId])).toEqual(
            [],
          );
          expect(storedObjects()).toEqual([]);
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
      );
    },
  );

  test(
    '形の正しくないIDの削除を拒否し、投稿を保持する',
    {
      meta: {
        ledger: {
          caseId: 'feedback-delete-invalid',
          variant: 'malformed-id',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const initial = await snapshot(fixture);
          const result = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () => deleteFeedbackAction('not-a-ulid'),
          );
          expect(result).toMatchObject({
            success: false,
            error: { message: '無効なフィードバックIDです' },
          });
          expect(await snapshot(fixture)).toEqual(initial);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
        { feedback: { status: 'NEW' } },
      );
    },
  );
});
