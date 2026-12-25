import { describe, expect, test } from 'vitest';

import {
  getFeedbackById,
  getFeedbackCounts,
  getFeedbackModerationInfo,
  searchFeedbacks,
} from '../adapter';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { feedbackIdOf } from '@/__tests__/helpers/integrationFeedback';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const TARGET = 'rpc:get_feedback_moderation_info';
const PERMISSION_DENIED = '42501';
const MODERATION_ROW = {
  admin_note: '同じ報告がほかにもある',
  page_url: 'https://example.com/sessions?q=%E5%A4%9C',
  browser_info: 'テスト用のブラウザー | 390x844',
};
const FEEDBACK = { feedback: { vote: true, officialComment: true } };

/** 運営メモ・送ったときの情報・状態の履歴のある投稿にする。 */
const fillPost = async (fixture: NotificationIntegrationFixture) => {
  const feedbackId = feedbackIdOf(fixture);
  const { error } = await createIntegrationAdminClient()
    .from('feedbacks')
    .update({ ...MODERATION_ROW, status: 'DONE' })
    .eq('feedback_id', feedbackId);
  expect(error).toBeNull();
  return feedbackId;
};

describe.sequential('運営だけが読む項目の利用者JWT境界', () => {
  test(
    'ログインしていない人は、運営だけが読む項目の関数を呼べない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-moderation-info-guest-deny',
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
          const feedbackId = await fillPost(fixture);
          const { client } = fixture.actors.anonymous;

          const info = await client.rpc('get_feedback_moderation_info', {
            p_feedback_id: feedbackId,
          });
          expect(info.error?.code).toBe(PERMISSION_DENIED);
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
        FEEDBACK,
      );
    },
  );

  for (const kind of ['creator-only', 'outsider'] as const) {
    test(
      `${kind}は、投稿とコメントと票を読めるが、運営メモと送ったときの情報は受け取らない`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-moderation-info-private',
            variant: kind,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor: kind }],
          async (fixture, evidence) => {
            const feedbackId = await fillPost(fixture);
            const actor = fixture.actors[kind];
            // fixture の票は outsider が入れている
            const hasVoted = kind === 'outsider';

            const info = await actor.client.rpc(
              'get_feedback_moderation_info',
              { p_feedback_id: feedbackId },
            );
            expect(info.error).toBeNull();
            expect(info.data).toEqual([]);

            const read = <T>(operation: () => Promise<T>) =>
              withIntegrationRequest(
                actor,
                fixture.journal.ownerTag,
                operation,
              );
            const detail = await read(() =>
              getFeedbackById(feedbackId, actor.identity.appUserId),
            );
            expect(detail).toMatchObject({
              success: true,
              data: {
                feedbackId,
                status: 'DONE',
                comments: [expect.objectContaining({ feedbackId })],
                hasVoted,
                mergedFeedbacks: [],
                statusHistory: [expect.objectContaining({ status: 'DONE' })],
              },
            });
            const list = await read(() =>
              searchFeedbacks(
                { statuses: ['DONE'] },
                'newest',
                20,
                0,
                actor.identity.appUserId,
              ),
            );
            expect(list).toMatchObject({
              success: true,
              data: {
                feedbacks: expect.arrayContaining([
                  expect.objectContaining({ feedbackId, hasVoted }),
                ]),
              },
            });
            expect(await read(getFeedbackCounts)).toMatchObject({
              success: true,
            });
            for (const value of Object.values(MODERATION_ROW)) {
              expect(JSON.stringify([detail, list])).not.toContain(value);
            }
            completeIntegrationCheck(evidence, TARGET, 'authorization');
          },
          FEEDBACK,
        );
      },
    );
  }

  test(
    '運営は、運営メモと送ったときの情報を関数から読める',
    {
      meta: {
        ledger: {
          caseId: 'feedback-moderation-info-read',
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
          const feedbackId = await fillPost(fixture);
          const { moderator } = fixture.actors;

          expect(
            await withIntegrationRequest(
              moderator,
              fixture.journal.ownerTag,
              () => getFeedbackModerationInfo(feedbackId),
            ),
          ).toEqual({
            success: true,
            data: {
              adminNote: MODERATION_ROW.admin_note,
              pageUrl: MODERATION_ROW.page_url,
              browserInfo: MODERATION_ROW.browser_info,
            },
          });
          completeIntegrationCheck(evidence, TARGET, 'response');
        },
        FEEDBACK,
      );
    },
  );
});
