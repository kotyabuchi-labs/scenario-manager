import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import {
  deleteFeedbackAsModeratorAction,
  updateStatusAction,
} from '../actions';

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
import {
  feedbackIdOf,
  readFeedbackRows,
} from '@/__tests__/helpers/integrationFeedback';
import {
  createIntegrationAdminClient,
  runScheduledFunction,
  withNotificationIntegrationFixture,
  withUserRowRemoved,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Database } from '@/db/types';

type DeletionInsert =
  Database['public']['Tables']['feedback_deletions']['Insert'];

const ACTION =
  'action:src/app/(main)/feedback/actions.ts#deleteFeedbackAsModeratorAction';
const RPC = 'rpc:delete_feedback_as_moderator';
const MODERATOR = [{ role: 'operator', actor: 'moderator' }] as const;
const PERMISSION_DENIED = '42501';
const CHECK_VIOLATION = '23514';
const NO_DATA_FOUND = 'P0002';
const REASON = '宣伝だけの投稿のため';
const DAY = 24 * 60 * 60 * 1000;

const removeAs = (
  { actors, journal }: NotificationIntegrationFixture,
  kind: 'anonymous' | 'creator-only' | 'moderator' | 'outsider',
  feedbackId: string,
  reason: string,
) =>
  withIntegrationRequest(actors[kind], journal.ownerTag, () =>
    deleteFeedbackAsModeratorAction(feedbackId, reason, false),
  );

/** 残った記録を見落とさないよう、RLS を通さずに読む。 */
const readDeletions = async (feedbackIds: readonly string[]) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('feedback_deletions')
    .select('*')
    .in('feedback_id', [...feedbackIds])
    .order('feedback_id');
  if (!isNil(error) || isNil(data))
    throw new Error('削除の記録を読み取れませんでした');
  return data;
};

/** 記録は利用者を参照するので、fixture の利用者を消す前に消す。 */
const withDeletionCleanup = async (
  feedbackIds: readonly string[],
  operation: () => Promise<void>,
) => {
  try {
    await operation();
  } finally {
    const { error } = await createIntegrationAdminClient()
      .from('feedback_deletions')
      .delete()
      .in('feedback_id', [...feedbackIds]);
    expect(error).toBeNull();
  }
};

const seedDeletion = async (row: Partial<DeletionInsert>) => {
  const { error } = await createIntegrationAdminClient()
    .from('feedback_deletions')
    .insert({
      feedback_id: ulid(),
      category: 'BUG',
      title: '消した投稿',
      description: '消した投稿の詳細',
      posted_at: '2026-12-01T00:00:00+00:00',
      reason: REASON,
      ...row,
    });
  expect(error).toBeNull();
};

describe.sequential('運営による削除の利用者JWT境界', () => {
  test(
    '運営が理由を書いて削除すると、投稿と画像が無くなり、元の内容と理由が記録される',
    {
      meta: {
        ledger: {
          caseId: 'feedback-moderator-delete',
          variant: 'moderator',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        MODERATOR,
        async (fixture, evidence) => {
          const { actors, journal } = fixture;
          const { feedbackId } = await sendPostWithImages(fixture);
          expect(
            await withIntegrationRequest(
              actors.moderator,
              journal.ownerTag,
              () => updateStatusAction(feedbackId, 'IN_PROGRESS'),
            ),
          ).toMatchObject({ success: true });
          const observe = async () => ({
            posts: await readOwnPosts(actors['creator-only']),
            elements: await readElementsAsModerator(actors, [feedbackId]),
            images: storedObjects(),
            deletions: await readDeletions([feedbackId]),
          });
          const before = await observe();
          const [post] = before.posts;
          expect(before.images).toHaveLength(2);

          await withDeletionCleanup([feedbackId], async () => {
            vi.mocked(revalidatePath).mockClear();
            // 画像を消せないと、投稿は残り、記録も作られない
            failNextBucketOperation('delete');
            expect(
              await removeAs(fixture, 'moderator', feedbackId, REASON),
            ).toMatchObject({ success: false });
            expect(await observe()).toEqual(before);
            expect(revalidatePath).not.toHaveBeenCalled();

            const startedAt = Date.now();
            expect(
              await removeAs(fixture, 'moderator', feedbackId, `  ${REASON}\n`),
            ).toMatchObject({ success: true });
            const after = await observe();
            expect(after).toEqual({
              posts: [],
              elements: [],
              images: [],
              deletions: [
                {
                  deletion_id: expect.any(String),
                  feedback_id: feedbackId,
                  category: post?.category,
                  title: post?.title,
                  description: post?.description,
                  author_id: actors['creator-only'].identity.appUserId,
                  posted_at: post?.created_at,
                  reason: REASON,
                  deleted_by: actors.moderator.identity.appUserId,
                  deleted_at: expect.any(String),
                },
              ],
            });
            const [deletion] = after.deletions;
            // DB と実行環境の時計のわずかなずれを許す
            expect(
              Math.abs(Date.parse(deletion?.deleted_at ?? '') - startedAt),
            ).toBeLessThan(60_000);
            expect(vi.mocked(revalidatePath).mock.calls).toEqual([
              ['/feedback'],
            ]);

            // もう一度送っても失敗し、記録は増えも変わりもしない
            expect(
              await removeAs(fixture, 'moderator', feedbackId, '別の理由'),
            ).toMatchObject({ success: false });
            const direct = await actors.moderator.client.rpc(
              'delete_feedback_as_moderator',
              { p_feedback_id: feedbackId, p_reason: '別の理由' },
            );
            expect(direct.error?.code).toBe(NO_DATA_FOUND);
            expect(await observe()).toEqual(after);

            // 投稿の ID は投稿者が決められる。同じ ID でまた投稿されても、前の記録を残したまま消せる
            const again = await actors['creator-only'].client
              .from('feedbacks')
              .insert({
                feedback_id: feedbackId,
                user_id: actors['creator-only'].identity.appUserId,
                category: 'OTHER',
                title: '同じ ID の投稿',
                description: '同じ ID でまた送った投稿',
              });
            expect(again.error).toBeNull();
            expect(
              await removeAs(fixture, 'moderator', feedbackId, '2回目の理由'),
            ).toMatchObject({ success: true });
            const twice = await observe();
            expect(twice.posts).toEqual([]);
            expect(twice.deletions).toHaveLength(2);
            expect(twice.deletions).toEqual(
              expect.arrayContaining([
                deletion,
                expect.objectContaining({
                  title: '同じ ID の投稿',
                  reason: '2回目の理由',
                }),
              ]),
            );
          });
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, ACTION, 'authorization');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  for (const [kind, message] of [
    ['anonymous', 'ログインが必要です'],
    ['creator-only', '管理者権限が必要です'],
    ['outsider', '管理者権限が必要です'],
  ] as const) {
    test(
      `${kind}は、DB を直接呼んでも運営の削除を行えず、投稿が残って記録も作られない`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-moderator-delete-deny',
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
            const feedbackId = feedbackIdOf(fixture);
            const before = await readFeedbackRows(feedbackId);
            expect(before.feedbacks).toHaveLength(1);

            await withDeletionCleanup([feedbackId], async () => {
              expect(
                await removeAs(fixture, kind, feedbackId, REASON),
              ).toMatchObject({ success: false, error: { message } });
              const direct = await fixture.actors[kind].client.rpc(
                'delete_feedback_as_moderator',
                { p_feedback_id: feedbackId, p_reason: REASON },
              );
              expect(direct.error?.code).toBe(PERMISSION_DENIED);

              expect(await readFeedbackRows(feedbackId)).toEqual(before);
              expect(await readDeletions([feedbackId])).toEqual([]);
              expect(revalidatePath).not.toHaveBeenCalled();
            });
            completeIntegrationCheck(evidence, ACTION, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'authorization');
          },
          { feedback: { status: 'NEW' } },
        );
      },
    );
  }

  test(
    '運営でも、理由を書いて削除する操作を通さずに、ほかの人の投稿を消せない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-moderator-delete-direct',
          variant: 'moderator',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        MODERATOR,
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const before = await readFeedbackRows(feedbackId);
          const direct = await fixture.actors.moderator.client
            .from('feedbacks')
            .delete()
            .eq('feedback_id', feedbackId)
            .select('feedback_id');
          expect(direct).toMatchObject({ error: null, data: [] });
          expect(await readFeedbackRows(feedbackId)).toEqual(before);
          completeIntegrationCheck(evidence, RPC, 'rls');
        },
        { feedback: { status: 'NEW' } },
      );
    },
  );

  test(
    '理由が空か500文字を超えると、DB を直接呼んでも受け付けず、500文字ちょうどなら削除する',
    {
      meta: {
        ledger: {
          caseId: 'feedback-moderator-delete-reason',
          variant: 'moderator',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        MODERATOR,
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const before = await readFeedbackRows(feedbackId);
          await withDeletionCleanup([feedbackId], async () => {
            for (const reason of ['', ' 　\n', 'あ'.repeat(501)]) {
              expect(
                await removeAs(fixture, 'moderator', feedbackId, reason),
              ).toMatchObject({
                success: false,
                error: { message: '削除の理由が正しくありません' },
              });
              const direct = await fixture.actors.moderator.client.rpc(
                'delete_feedback_as_moderator',
                { p_feedback_id: feedbackId, p_reason: reason },
              );
              expect(direct.error?.code).toBe(CHECK_VIOLATION);
            }
            expect(
              await removeAs(fixture, 'moderator', 'not-a-ulid', REASON),
            ).toMatchObject({
              success: false,
              error: { message: '無効なフィードバックIDです' },
            });
            expect(await readFeedbackRows(feedbackId)).toEqual(before);
            expect(await readDeletions([feedbackId])).toEqual([]);
            expect(revalidatePath).not.toHaveBeenCalled();

            // 前後の空白は数えず、絵文字は1文字と数える
            const longest = '🎲'.repeat(500);
            expect(
              await removeAs(fixture, 'moderator', feedbackId, ` ${longest} `),
            ).toMatchObject({ success: true });
            expect(await readDeletions([feedbackId])).toMatchObject([
              { reason: longest },
            ]);
          });
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
        { feedback: { status: 'DONE' } },
      );
    },
  );

  for (const kind of [
    'anonymous',
    'creator-only',
    'outsider',
    'moderator',
  ] as const) {
    test(
      `${kind}は、DB を直接呼んで削除の記録を${kind === 'moderator' ? '読めるが、' : '読めず、'}足す・書き換える・消すこともできない`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-deletion-log-access',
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
            const feedbackId = feedbackIdOf(fixture);
            const addedId = ulid();
            await withDeletionCleanup([feedbackId, addedId], async () => {
              expect(
                await removeAs(fixture, 'moderator', feedbackId, REASON),
              ).toMatchObject({ success: true });
              const before = await readDeletions([feedbackId]);
              expect(before).toHaveLength(1);

              const log = () =>
                fixture.actors[kind].client.from('feedback_deletions');
              const read = await log()
                .select('*')
                .eq('feedback_id', feedbackId);
              if (kind === 'anonymous')
                expect(read.error?.code).toBe(PERMISSION_DENIED);
              else
                expect(read).toMatchObject({
                  error: null,
                  data: kind === 'moderator' ? before : [],
                });

              const writes = await Promise.all([
                log().insert({
                  feedback_id: addedId,
                  category: 'BUG',
                  title: '足した記録',
                  description: '足した記録の詳細',
                  posted_at: '2026-12-01T00:00:00+00:00',
                  reason: REASON,
                }),
                log()
                  .update({ reason: '書き換えた理由' })
                  .eq('feedback_id', feedbackId),
                log().delete().eq('feedback_id', feedbackId),
              ]);
              expect(writes.map(({ error }) => error?.code)).toEqual([
                PERMISSION_DENIED,
                PERMISSION_DENIED,
                PERMISSION_DENIED,
              ]);
              expect(await readDeletions([feedbackId, addedId])).toEqual(
                before,
              );
            });
            completeIntegrationCheck(evidence, RPC, 'rls');
          },
          { feedback: { status: 'NEW' } },
        );
      },
    );
  }

  test(
    '削除から1年を過ぎた記録だけが、定期の処理で消える',
    {
      meta: {
        ledger: {
          caseId: 'feedback-deletion-log-retention',
          variant: 'moderator',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        MODERATOR,
        async (_fixture, evidence) => {
          const [expired, kept] = [ulid(), ulid()];
          const oneYearAgo = new Date();
          oneYearAgo.setUTCFullYear(oneYearAgo.getUTCFullYear() - 1);
          await withDeletionCleanup([expired, kept], async () => {
            for (const [feedbackId, offset] of [
              [expired, -DAY],
              [kept, DAY],
            ] as const)
              await seedDeletion({
                feedback_id: feedbackId,
                deleted_at: new Date(
                  oneYearAgo.getTime() + offset,
                ).toISOString(),
              });
            await runScheduledFunction('purge_expired_feedback_deletions');
            expect(
              (await readDeletions([expired, kept])).map(
                ({ feedback_id }) => feedback_id,
              ),
            ).toEqual([kept]);
          });
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '投稿者と削除した人の利用者を消しても、記録は残り、その人への参照だけが外れる',
    {
      meta: {
        ledger: {
          caseId: 'feedback-deletion-log-user-removed',
          variant: 'moderator',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        MODERATOR,
        async ({ actors }, evidence) => {
          const feedbackId = ulid();
          const authorId = actors.outsider.identity.appUserId;
          const moderatorId = actors.moderator.identity.appUserId;
          await withDeletionCleanup([feedbackId], async () => {
            await seedDeletion({
              feedback_id: feedbackId,
              author_id: authorId,
              deleted_by: moderatorId,
            });
            const [before] = await readDeletions([feedbackId]);
            await withUserRowRemoved(authorId, async () => {
              expect(await readDeletions([feedbackId])).toEqual([
                { ...before, author_id: null },
              ]);
              await withUserRowRemoved(moderatorId, async () => {
                expect(await readDeletions([feedbackId])).toEqual([
                  { ...before, author_id: null, deleted_by: null },
                ]);
              });
            });
          });
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );
});
