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
const MODERATION_COLUMNS = ['admin_note', 'page_url', 'browser_info'] as const;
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

type Client = NotificationIntegrationFixture['actors']['anonymous']['client'];

/** 運営だけが読む列を、DB を直接呼んで読もうとしても、どの形でも拒否されることを確かめる。 */
const expectModerationColumnsDenied = async (
  client: Client,
  feedbackId: string,
) => {
  for (const column of MODERATION_COLUMNS) {
    const direct = await client
      .from('feedbacks')
      .select(column)
      .eq('feedback_id', feedbackId);
    expect(direct.error?.code, `${column} の取得`).toBe(PERMISSION_DENIED);

    // 値を返さなくても、一致したかどうかや並び順から推測できる
    const filtered = await client
      .from('feedbacks')
      .select('feedback_id')
      .not(column, 'is', null);
    expect(filtered.error?.code, `${column} の絞り込み`).toBe(
      PERMISSION_DENIED,
    );
    const sorted = await client
      .from('feedbacks')
      .select('feedback_id')
      .order(column);
    expect(sorted.error?.code, `${column} の並べ替え`).toBe(PERMISSION_DENIED);

    const embedded = await client
      .from('feedback_comments')
      .select(`comment_id, feedbacks(${column})`)
      .eq('feedback_id', feedbackId);
    expect(embedded.error?.code, `${column} の埋め込み`).toBe(
      PERMISSION_DENIED,
    );
  }
  const all = await client
    .from('feedbacks')
    .select('*')
    .eq('feedback_id', feedbackId);
  expect(all.error?.code, 'すべての列の取得').toBe(PERMISSION_DENIED);
};

describe.sequential('フィードバックの読み取りの利用者JWT境界', () => {
  test(
    'ログインしていない人は、DB を直接呼んでも、投稿・コメント・状態の履歴・票のどれも読めない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-reads-guest-deny',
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

          for (const table of [
            'feedbacks',
            'feedback_comments',
            'feedback_status_history',
            'feedback_votes',
          ] as const) {
            const { data, error } = await client
              .from(table)
              .select('feedback_id')
              .eq('feedback_id', feedbackId);
            expect(error?.code, table).toBe(PERMISSION_DENIED);
            expect(data, table).toBeNull();
          }
          await expectModerationColumnsDenied(client, feedbackId);

          const counts = await client.rpc(
            'count_feedbacks_by_category_and_status',
          );
          expect(counts.error?.code).toBe(PERMISSION_DENIED);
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
      `${kind}は、投稿とコメントと票を読めるが、運営メモと送ったときの情報はどの経路からも読めない`,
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

            await expectModerationColumnsDenied(actor.client, feedbackId);
            const info = await actor.client.rpc(
              'get_feedback_moderation_info',
              { p_feedback_id: feedbackId },
            );
            expect(info.error).toBeNull();
            expect(info.data).toEqual([]);

            // 運営メモを書き込もうとした結果からも、今の値と同じかどうかが分からない
            const writes = await Promise.all(
              [MODERATION_ROW.admin_note, '違うメモ', null].map((adminNote) =>
                actor.client
                  .from('feedbacks')
                  .update({ admin_note: adminNote })
                  .eq('feedback_id', feedbackId),
              ),
            );
            const [first] = writes;
            // 投稿者は断られ、ほかの利用者は対象の行が無い
            expect(first?.error?.code).toBe(
              kind === 'creator-only' ? PERMISSION_DENIED : undefined,
            );
            for (const { error, status } of writes)
              expect({ error, status }).toEqual({
                error: first?.error,
                status: first?.status,
              });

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
