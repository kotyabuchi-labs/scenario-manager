import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { describe, expect, test, vi } from 'vitest';

import { updateStatusAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withNotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const TARGET = 'action:src/app/(main)/feedback/actions.ts#updateStatusAction';
const FEEDBACK = { feedback: { status: 'NEW' } } as const;
const denied = [
  { variant: 'anonymous', message: 'ログインが必要です' },
  { variant: 'creator-only', message: '管理者権限が必要です' },
  { variant: 'outsider', message: '管理者権限が必要です' },
] as const;

/** 運営のJWTで、投稿とその状態の履歴を読む。 */
const snapshot = async ({
  actors,
  feedback,
}: NotificationIntegrationFixture) => {
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  const { client } = actors.moderator;
  const [row, history] = await Promise.all([
    client
      .from('feedbacks')
      .select('*')
      .eq('feedback_id', feedback.feedbackId)
      .single(),
    client
      .from('feedback_status_history')
      .select('*')
      .eq('feedback_id', feedback.feedbackId),
  ]);
  if (
    !isNil(row.error) ||
    isNil(row.data) ||
    !isNil(history.error) ||
    isNil(history.data)
  )
    throw new Error('利用者JWTによるフィードバックの観測に失敗しました');
  return { feedback: row.data, history: history.data };
};

const feedbackIdOf = ({ feedback }: NotificationIntegrationFixture) => {
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  return feedback.feedbackId;
};

describe.sequential('フィードバックの状態の変更Actionの利用者JWT境界', () => {
  test(
    '運営が状態を変えると、投稿の状態が変わり、運営が変えた履歴が1行できる',
    {
      meta: {
        ledger: {
          caseId: 'feedback-status-update',
          variant: 'moderator',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'moderator' }],
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const initial = await snapshot(fixture);
          const result = await withIntegrationRequest(
            fixture.actors.moderator,
            fixture.journal.ownerTag,
            () => updateStatusAction(feedbackId, 'IN_PROGRESS'),
          );
          expect(result.success).toBe(true);

          expect(await snapshot(fixture)).toEqual({
            feedback: {
              ...initial.feedback,
              status: 'IN_PROGRESS',
              updated_at: expect.any(String),
            },
            history: [
              {
                feedback_id: feedbackId,
                status: 'IN_PROGRESS',
                changed_by: fixture.actors.moderator.identity.appUserId,
                changed_at: expect.any(String),
              },
            ],
          });
          expect(vi.mocked(revalidatePath).mock.calls).toEqual([
            ['/feedback'],
            [`/feedback/${feedbackId}`],
          ]);
          completeIntegrationCheck(evidence, TARGET, 'persist');
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
        FEEDBACK,
      );
    },
  );

  for (const { variant, message } of denied) {
    test(
      `${variant}の状態の変更を拒否し、投稿と履歴を保持する`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-status-update-deny',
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
            const initial = await snapshot(fixture);
            const result = await withIntegrationRequest(
              fixture.actors[variant],
              fixture.journal.ownerTag,
              () => updateStatusAction(feedbackIdOf(fixture), 'IN_PROGRESS'),
            );
            expect(result).toMatchObject({
              success: false,
              error: { message },
            });
            expect(await snapshot(fixture)).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, TARGET, 'authorization');
          },
          FEEDBACK,
        );
      },
    );
  }

  test(
    '知らない状態への変更を拒否し、投稿と履歴を保持する',
    {
      meta: {
        ledger: {
          caseId: 'feedback-status-update-invalid',
          variant: 'unknown-status',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'moderator' }],
        async (fixture, evidence) => {
          const initial = await snapshot(fixture);
          const result = await withIntegrationRequest(
            fixture.actors.moderator,
            fixture.journal.ownerTag,
            () => updateStatusAction(feedbackIdOf(fixture), 'ARCHIVED'),
          );
          expect(result).toMatchObject({
            success: false,
            error: { message: '無効なステータスです' },
          });
          expect(await snapshot(fixture)).toEqual(initial);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
        FEEDBACK,
      );
    },
  );
});
