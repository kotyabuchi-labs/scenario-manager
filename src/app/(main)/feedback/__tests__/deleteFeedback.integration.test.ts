import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { describe, expect, test, vi } from 'vitest';

import { deleteFeedbackAction } from '../actions';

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
