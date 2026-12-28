import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { describe, expect, test, vi } from 'vitest';

import { updateStatusAction } from '../actions';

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
import { withUtcOffsetFallback } from '@/lib/sessionSchedule';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const TARGET = 'action:src/app/(main)/feedback/actions.ts#updateStatusAction';
/** 履歴と更新の日時が、保存した時刻とみなせる差。 */
const SAVED_WITHIN_MS = 60_000;
const FEEDBACK = { feedback: { status: 'NEW' } } as const;
const denied = [
  { variant: 'anonymous', message: 'ログインが必要です' },
  { variant: 'creator-only', message: '管理者権限が必要です' },
  { variant: 'outsider', message: '管理者権限が必要です' },
] as const;

/** 投稿とその状態の履歴を読む。運営だけが読む列も比べるので、列の権限を通さない。 */
const snapshot = async (fixture: NotificationIntegrationFixture) => {
  const feedbackId = feedbackIdOf(fixture);
  const client = createIntegrationAdminClient();
  const [row, history] = await Promise.all([
    client.from('feedbacks').select('*').eq('feedback_id', feedbackId).single(),
    client
      .from('feedback_status_history')
      .select('*')
      .eq('feedback_id', feedbackId),
  ]);
  if (
    !isNil(row.error) ||
    isNil(row.data) ||
    !isNil(history.error) ||
    isNil(history.data)
  )
    throw new Error('フィードバックの観測に失敗しました');
  return { feedback: row.data, history: history.data };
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

  test(
    '状態が変わるたびに履歴が1件増えて更新日時も変わり、優先度と運営メモだけの更新ではどちらも変わらない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-status-history',
          variant: 'history',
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
          const changed: string[] = [];
          const readUpdatedAt = async () => {
            const [feedback] = (await readFeedbackRows(feedbackId)).feedbacks;
            if (isNil(feedback)) throw new Error('投稿がありません');
            return feedback.updated_at;
          };
          const expectJustNow = (updatedAt: string) =>
            expect(
              Math.abs(
                Date.parse(withUtcOffsetFallback(updatedAt)) - Date.now(),
              ),
            ).toBeLessThan(SAVED_WITHIN_MS);
          const save = async (
            status: string,
            priority: string | null = null,
            note?: string,
          ) => {
            const startedAt = Date.now();
            const before = (await readFeedbackRows(feedbackId)).history;
            const result = await withIntegrationRequest(
              fixture.actors.moderator,
              fixture.journal.ownerTag,
              () => updateStatusAction(feedbackId, status, priority, note),
            );
            expect(result.success).toBe(true);
            const { history } = await readFeedbackRows(feedbackId);
            expect(history.slice(0, before.length)).toEqual(before);
            expect(history.map((row) => row.status)).toEqual(changed);
            // 変わった日時は、保存した時刻になる
            for (const { changed_at } of history.slice(before.length))
              expect(Math.abs(Date.parse(changed_at) - startedAt)).toBeLessThan(
                SAVED_WITHIN_MS,
              );
          };

          // 題名・種類・詳細は、どれか1つを変えるだけでも更新日時が変わる
          let editedAt = await readUpdatedAt();
          for (const change of [
            { title: '書き直した題名' },
            { category: 'UI_UX' },
            { description: '書き直した詳細' },
          ] as const) {
            const edited = await fixture.actors['creator-only'].client
              .from('feedbacks')
              .update(change)
              .eq('feedback_id', feedbackId)
              .select('title, category, description')
              .single();
            expect(edited.data).toMatchObject(change);
            const previous = editedAt;
            editedAt = await readUpdatedAt();
            expect(editedAt, JSON.stringify(change)).not.toBe(previous);
            expectJustNow(editedAt);
          }
          expect((await readFeedbackRows(feedbackId)).history).toEqual([]);

          await save('NEW', 'HIGH', '確認しました');
          expect(await readUpdatedAt()).toBe(editedAt);
          changed.push('IN_PROGRESS');
          await save('IN_PROGRESS', 'HIGH');
          const startedAt = await readUpdatedAt();
          expect(startedAt).not.toBe(editedAt);
          expectJustNow(startedAt);
          await save('IN_PROGRESS', 'LOW', '担当を決めました');
          expect(await readUpdatedAt()).toBe(startedAt);
          changed.push('DONE');
          await save('DONE');
          changed.push('IN_PROGRESS');
          await save('IN_PROGRESS');
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
        FEEDBACK,
      );
    },
  );

  for (const { variant, actor, status } of [
    { variant: 'creator-only', actor: 'creator-only', status: 'NEW' },
    { variant: 'outsider', actor: 'outsider', status: 'NEW' },
    // 検討中の投稿を投稿者が戻せるのは新規だけで、ほかの状態にはできない
    { variant: 'triaged', actor: 'creator-only', status: 'TRIAGED' },
  ] as const) {
    test(
      `${actor}は、DB を直接呼んでも、${status}の投稿の状態・優先度・運営メモを変えられない`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-status-direct-deny',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor }],
          async (fixture, evidence) => {
            const feedbackId = feedbackIdOf(fixture);
            const before = await readFeedbackRows(feedbackId);
            for (const change of [
              { status: 'PLANNED' },
              { status: 'IN_PROGRESS' },
              { status: 'DONE' },
              { status: 'WONT_FIX' },
              { status: 'DUPLICATE' },
              { priority: 'HIGH' },
              { admin_note: '自分で書いたメモ' },
            ] as const) {
              const direct = await fixture.actors[actor].client
                .from('feedbacks')
                .update(change)
                .eq('feedback_id', feedbackId)
                .select('feedback_id');
              // 投稿者は列の変更を拒否され、ほかの利用者には変えられる行が無い
              if (actor === 'creator-only')
                expect(direct.error?.code).toBe('42501');
              else expect(direct).toMatchObject({ error: null, data: [] });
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
