import { revalidatePath } from 'next/cache';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import { setVoteAction } from '../actions';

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

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const TARGET = 'action:src/app/(main)/feedback/actions.ts#setVoteAction';

/** 投票した人（fixture の outsider）が1人いる投稿。 */
const VOTED = { feedback: { status: 'NEW', vote: true } } as const;

const vote = (
  { actors, journal }: NotificationIntegrationFixture,
  actor: NotificationUser | 'anonymous',
  feedbackId: string,
  hasVoted = true,
) =>
  withIntegrationRequest(actors[actor], journal.ownerTag, () =>
    setVoteAction(feedbackId, hasVoted),
  );

/** 投稿の票数と、投票した人の ID。 */
const readVotes = async (feedbackId: string) => {
  const { feedbacks, votes } = await readFeedbackRows(feedbackId);
  return {
    count: feedbacks[0]?.vote_count,
    voters: votes.map(({ user_id }) => user_id),
  };
};

describe.sequential('投票Actionの利用者JWT境界', () => {
  test(
    '投票すると本人の票が1票増え、もう一度押すと無くなり、票数はいつも票の件数と同じになる',
    {
      meta: {
        ledger: {
          caseId: 'feedback-vote-toggle',
          variant: 'applicant',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'applicant' }],
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const applicantId = fixture.actors.applicant.identity.appUserId;
          const outsiderId = fixture.actors.outsider.identity.appUserId;
          expect(await readVotes(feedbackId)).toEqual({
            count: 1,
            voters: [outsiderId],
          });
          const readUpdatedAt = async () =>
            (await readFeedbackRows(feedbackId)).feedbacks[0]?.updated_at;
          const updatedAt = await readUpdatedAt();
          expect(updatedAt).toEqual(expect.any(String));

          // 応答が途切れて同じ投票を送り直しても、取り消しにならず、票も増えない
          expect(await vote(fixture, 'applicant', feedbackId)).toEqual(
            ok(undefined),
          );
          expect(await vote(fixture, 'applicant', feedbackId)).toEqual(
            ok(undefined),
          );
          expect(await readVotes(feedbackId)).toEqual({
            count: 2,
            voters: [applicantId, outsiderId].sort(),
          });
          expect(vi.mocked(revalidatePath).mock.calls).toEqual([
            ['/feedback'],
            [`/feedback/${feedbackId}`],
            ['/feedback'],
            [`/feedback/${feedbackId}`],
          ]);

          expect(await vote(fixture, 'applicant', feedbackId, false)).toEqual(
            ok(undefined),
          );
          // 応答が途切れて同じ取り消しを送り直しても、投票に戻らない
          expect(await vote(fixture, 'applicant', feedbackId, false)).toEqual(
            ok(undefined),
          );
          expect(await readVotes(feedbackId)).toEqual({
            count: 1,
            voters: [outsiderId],
          });

          expect(await readUpdatedAt()).toBe(updatedAt);

          // 票数が実際より少なく記録されていても、票を消して0未満にならない
          const lowered = await createIntegrationAdminClient()
            .from('feedbacks')
            .update({ vote_count: 0 })
            .eq('feedback_id', feedbackId);
          expect(lowered.error).toBeNull();
          const removed = await fixture.actors.outsider.client
            .from('feedback_votes')
            .delete()
            .eq('feedback_id', feedbackId)
            .eq('user_id', outsiderId);
          expect(removed.error).toBeNull();
          expect(await readVotes(feedbackId)).toEqual({ count: 0, voters: [] });
          completeIntegrationCheck(evidence, TARGET, 'persist');
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
        VOTED,
      );
    },
  );

  test(
    'ログインしていない投票を拒否し、票を記録しない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-vote-deny',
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
          const feedbackId = feedbackIdOf(fixture);
          const before = await readFeedbackRows(feedbackId);

          expect(await vote(fixture, 'anonymous', feedbackId)).toMatchObject({
            success: false,
            error: { message: 'ログインが必要です' },
          });

          expect(await readFeedbackRows(feedbackId)).toEqual(before);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
        VOTED,
      );
    },
  );

  test(
    '形の正しくない ID と存在しない投稿への投票を拒否し、票を記録しない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-vote-invalid',
          variant: 'applicant',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'applicant' }],
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const before = await readFeedbackRows(feedbackId);
          const unknownId = ulid();

          expect(await vote(fixture, 'applicant', 'not-a-ulid')).toMatchObject({
            success: false,
            error: { message: '無効なフィードバックIDです' },
          });
          expect(await vote(fixture, 'applicant', unknownId)).toMatchObject({
            success: false,
          });

          expect((await readFeedbackRows(unknownId)).votes).toEqual([]);
          expect(await readFeedbackRows(feedbackId)).toEqual(before);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
        VOTED,
      );
    },
  );

  test(
    'ほかの利用者の票は、DB を直接呼んでも作れず、消せない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-vote-others',
          variant: 'applicant',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'applicant' }],
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const before = await readFeedbackRows(feedbackId);
          const votes = () =>
            fixture.actors.applicant.client.from('feedback_votes');

          const created = await votes().insert({
            feedback_id: feedbackId,
            user_id: fixture.actors['keeper-only'].identity.appUserId,
          });
          expect(created.error?.code).toBe('42501');

          const removed = await votes()
            .delete()
            .eq('feedback_id', feedbackId)
            .eq('user_id', fixture.actors.outsider.identity.appUserId)
            .select('user_id');
          expect(removed).toMatchObject({ error: null, data: [] });

          expect(await readFeedbackRows(feedbackId)).toEqual(before);
          completeIntegrationCheck(evidence, TARGET, 'rls');
        },
        VOTED,
      );
    },
  );

  for (const variant of ['applicant', 'outsider'] as const) {
    test(
      `${variant}は、対応が終わった投稿に、DB を直接呼んでも投票も取り消しもできない`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-vote-closed',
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
            const { client, identity } = fixture.actors[variant];
            const row = {
              feedback_id: feedbackId,
              user_id: identity.appUserId,
            };
            const votes = () => client.from('feedback_votes');

            for (const status of ['DONE', 'WONT_FIX', 'DUPLICATE'] as const) {
              const closed = await createIntegrationAdminClient()
                .from('feedbacks')
                .update({ status })
                .eq('feedback_id', feedbackId);
              expect(closed.error).toBeNull();
              const before = await readFeedbackRows(feedbackId);

              // outsider の票だけが先に入っている
              const { error } = await (variant === 'outsider'
                ? votes().delete().match(row)
                : votes().insert(row));
              expect(error?.code).toBe('42501');
              expect(await vote(fixture, variant, feedbackId)).toEqual({
                success: false,
                error: { message: 'この投稿への投票は終了しました' },
              });

              expect(await readFeedbackRows(feedbackId)).toEqual(before);
            }
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, TARGET, 'authorization');
            completeIntegrationCheck(evidence, TARGET, 'rls');
          },
          VOTED,
        );
      },
    );
  }

  test(
    '同じ利用者は、どの経路からも同じ投稿に2票目を入れられない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-vote-single',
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
          const outsiderId = fixture.actors.outsider.identity.appUserId;
          const before = await readFeedbackRows(feedbackId);

          for (const client of [
            fixture.actors.outsider.client,
            createIntegrationAdminClient(),
          ]) {
            const { error } = await client
              .from('feedback_votes')
              .insert({ feedback_id: feedbackId, user_id: outsiderId });
            expect(error?.code).toBe('23505');
          }
          expect(await readFeedbackRows(feedbackId)).toEqual(before);

          // 画面からの操作は、2票目を作らずに票を消す
          expect(await vote(fixture, 'outsider', feedbackId, false)).toEqual(
            ok(undefined),
          );
          expect(await readVotes(feedbackId)).toEqual({ count: 0, voters: [] });
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
        VOTED,
      );
    },
  );

  test(
    '利用者を削除すると、その利用者の票だけがすべて消える',
    {
      meta: {
        ledger: {
          caseId: 'feedback-vote-user-deleted',
          variant: 'applicant',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'applicant' }],
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const applicantId = fixture.actors.applicant.identity.appUserId;
          expect((await vote(fixture, 'applicant', feedbackId)).success).toBe(
            true,
          );
          expect((await readVotes(feedbackId)).count).toBe(2);
          // 投票が終わった投稿の票も、残さずに消える
          const admin = createIntegrationAdminClient();
          const closed = await admin
            .from('feedbacks')
            .update({ status: 'DONE' })
            .eq('feedback_id', feedbackId);
          expect(closed.error).toBeNull();

          const { error } = await admin
            .from('users')
            .delete()
            .eq('user_id', applicantId);
          expect(error).toBeNull();

          expect(await readVotes(feedbackId)).toEqual({
            count: 1,
            voters: [fixture.actors.outsider.identity.appUserId],
          });
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
        VOTED,
      );
    },
  );

  for (const variant of ['applicant', 'creator-only', 'moderator'] as const) {
    test(
      `${variant}は、DB を直接呼んでも票数とコメント数を書き換えられない`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-vote-count-direct',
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

            for (const change of [{ vote_count: 99 }, { comment_count: 99 }]) {
              const { error } = await fixture.actors[variant].client
                .from('feedbacks')
                .update(change)
                .eq('feedback_id', feedbackId);
              expect(error?.code).toBe('42501');
            }

            expect(await readFeedbackRows(feedbackId)).toEqual(before);
            completeIntegrationCheck(evidence, TARGET, 'rls');
          },
          VOTED,
        );
      },
    );
  }
});
