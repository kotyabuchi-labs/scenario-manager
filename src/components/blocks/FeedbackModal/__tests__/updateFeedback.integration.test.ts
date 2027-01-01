import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { updateFeedbackAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  feedbackIdOf,
  readFeedbackRows,
} from '@/__tests__/helpers/integrationFeedback';
import { withNotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const TARGET =
  'action:src/components/blocks/FeedbackModal/actions.ts#updateFeedbackAction';

const EDIT = {
  category: 'BUG',
  title: '書き直した題名',
  description: '書き直した詳細です。',
} as const;

const edit = (
  fixture: NotificationIntegrationFixture,
  actor: 'anonymous' | 'creator-only' | 'moderator' | 'outsider',
  feedbackId: string,
  values: Parameters<typeof updateFeedbackAction>[1] = EDIT,
) =>
  withIntegrationRequest(fixture.actors[actor], fixture.journal.ownerTag, () =>
    updateFeedbackAction(feedbackId, values, false),
  );

const denied = [
  {
    variant: 'anonymous',
    status: 'NEW',
    error: { reason: 'unauthenticated', message: 'ログインが必要です' },
  },
  {
    variant: 'outsider',
    status: 'NEW',
    error: { message: '編集権限がありません' },
  },
  {
    variant: 'moderator',
    status: 'NEW',
    error: { message: '編集権限がありません' },
  },
  {
    variant: 'closed',
    status: 'PLANNED',
    error: { message: '受付中または検討中のフィードバックのみ編集できます' },
  },
] as const;

/** 種類・題名・詳細を1つずつ変える。どれか1つだけ守られていない場合も見つけるため。 */
const CHANGES = [
  { category: EDIT.category },
  { title: EDIT.title },
  { description: EDIT.description },
] as const;

describe.sequential('フィードバックの編集Actionの利用者JWT境界', () => {
  test(
    '投稿者が検討中の投稿を直すと、種類・題名・詳細が変わり、状態が新規に戻る',
    {
      meta: {
        ledger: {
          caseId: 'feedback-edit-save',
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
          const feedbackId = feedbackIdOf(fixture);
          const before = await readFeedbackRows(feedbackId);

          expect(await edit(fixture, 'creator-only', feedbackId)).toEqual({
            success: true,
          });

          const after = await readFeedbackRows(feedbackId);
          expect(after.feedbacks).toEqual([
            {
              ...before.feedbacks[0],
              ...EDIT,
              status: 'NEW',
              updated_at: expect.any(String),
            },
          ]);
          expect(after.history.map(({ status }) => status)).toEqual(['NEW']);
          expect(vi.mocked(revalidatePath).mock.calls).toEqual([
            ['/feedback'],
            [`/feedback/${feedbackId}`],
          ]);
          completeIntegrationCheck(evidence, TARGET, 'persist');
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
        { feedback: { status: 'TRIAGED' } },
      );
    },
  );

  for (const { variant, status, error } of denied) {
    test(
      `${variant}の編集を拒否し、投稿を保持する`,
      {
        meta: {
          ledger: { caseId: 'feedback-edit-deny', variant, binding: 'main' },
        },
      },
      async (context) => {
        const actor = variant === 'closed' ? 'creator-only' : variant;
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor }],
          async (fixture, evidence) => {
            const feedbackId = feedbackIdOf(fixture);
            const before = await readFeedbackRows(feedbackId);

            expect(await edit(fixture, actor, feedbackId)).toEqual({
              success: false,
              error,
            });

            expect(await readFeedbackRows(feedbackId)).toEqual(before);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, TARGET, 'authorization');
          },
          { feedback: { status } },
        );
      },
    );
  }

  test(
    '形の正しくない ID と、上限を超えた題名・詳細を拒否し、投稿を保持する',
    {
      meta: {
        ledger: {
          caseId: 'feedback-edit-invalid',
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
          const feedbackId = feedbackIdOf(fixture);
          const before = await readFeedbackRows(feedbackId);

          expect(await edit(fixture, 'creator-only', 'not-a-ulid')).toEqual({
            success: false,
            error: { message: '無効なフィードバックIDです' },
          });
          for (const values of [
            { ...EDIT, title: 'あ'.repeat(101) },
            { ...EDIT, description: 'あ'.repeat(2001) },
          ]) {
            expect(
              await edit(fixture, 'creator-only', feedbackId, values),
            ).toMatchObject({ success: false });
          }

          expect(await readFeedbackRows(feedbackId)).toEqual(before);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
        { feedback: { status: 'NEW' } },
      );
    },
  );

  for (const { variant, status } of [
    { variant: 'creator-only', status: 'PLANNED' },
    { variant: 'moderator', status: 'NEW' },
    { variant: 'outsider', status: 'NEW' },
  ] as const) {
    test(
      `${variant}は、DB を直接呼んでも、${status}の投稿の種類・題名・詳細を変えられない`,
      {
        meta: {
          ledger: {
            caseId:
              variant === 'creator-only'
                ? 'feedback-edit-direct-closed'
                : 'feedback-edit-direct-others',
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

            for (const change of CHANGES) {
              const direct = await fixture.actors[variant].client
                .from('feedbacks')
                .update(change)
                .eq('feedback_id', feedbackId)
                .select('feedback_id');
              // 運営でも投稿者でもない利用者には、変えられる行が無い
              if (variant === 'outsider')
                expect(direct).toMatchObject({ error: null, data: [] });
              else expect(direct.error?.code).toBe('42501');
            }

            expect(await readFeedbackRows(feedbackId)).toEqual(before);
            completeIntegrationCheck(evidence, TARGET, 'rls');
          },
          { feedback: { status } },
        );
      },
    );
  }
});
