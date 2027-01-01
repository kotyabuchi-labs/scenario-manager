import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  createCommentAction,
  deleteFeedbackAction,
  updateStatusAction,
} from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { feedbackIdOf } from '@/__tests__/helpers/integrationFeedback';
import {
  readNotifications,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const STATUS = 'action:src/app/(main)/feedback/actions.ts#updateStatusAction';
const COMMENT = 'action:src/app/(main)/feedback/actions.ts#createCommentAction';
const DELETE = 'action:src/app/(main)/feedback/actions.ts#deleteFeedbackAction';

/** 投票した人（fixture の outsider）がいる、受付中の投稿。 */
const VOTED = { feedback: { status: 'NEW', vote: true } } as const;

const USERS = [
  'creator-only',
  'keeper-only',
  'applicant',
  'confirmed-player',
  'outsider',
  'moderator',
] as const satisfies readonly NotificationUser[];

type Fixture = NotificationIntegrationFixture;

/** 全利用者の通知を、利用者ごとのJWTで読み直す。 */
const readAll = async (fixture: Fixture) =>
  Object.fromEntries(
    await Promise.all(
      USERS.map(async (kind) => [
        kind,
        await readNotifications(fixture.actors[kind]),
      ]),
    ),
  );

/** 投稿者（creator-only）だけに notice が1件あり、ほかの利用者には無い。 */
const onlyCreator = (notice: unknown) =>
  Object.fromEntries(
    USERS.map((kind) => [kind, kind === 'creator-only' ? [notice] : []]),
  );

const noOne = Object.fromEntries(USERS.map((kind) => [kind, []]));

describe.sequential('フィードバックの通知', () => {
  test(
    '運営が状態を変えると、投稿者にだけ変わった後の状態の通知が1件でき、投票した人にはできない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-feedback-status-changed',
          variant: 'notify-on-status',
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
          const result = await withIntegrationRequest(
            fixture.actors.moderator,
            fixture.journal.ownerTag,
            () => updateStatusAction(feedbackId, 'IN_PROGRESS'),
          );
          expect(result.success).toBe(true);

          expect(await readAll(fixture)).toEqual(
            onlyCreator(
              expect.objectContaining({
                recipient_id: fixture.actors['creator-only'].identity.appUserId,
                actor_id: fixture.actors.moderator.identity.appUserId,
                type: 'FEEDBACK_STATUS_CHANGED',
                session_id: null,
                feedback_id: feedbackId,
                comment_id: null,
                feedback_status: 'IN_PROGRESS',
                is_read: false,
              }),
            ),
          );
          completeIntegrationCheck(evidence, STATUS, 'persist');
        },
        VOTED,
      );
    },
  );

  test(
    '運営が公式のコメントを書くと、投稿者にだけそのコメントの通知が1件でき、投票した人にはできない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-feedback-official-comment',
          variant: 'notify-on-official-comment',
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
          const commentId = ulid();
          const result = await withIntegrationRequest(
            fixture.actors.moderator,
            fixture.journal.ownerTag,
            () =>
              createCommentAction(feedbackId, '対応を始めました', commentId),
          );
          if (!result.success)
            throw new Error('公式のコメントが拒否されました');

          expect(await readAll(fixture)).toEqual(
            onlyCreator(
              expect.objectContaining({
                recipient_id: fixture.actors['creator-only'].identity.appUserId,
                actor_id: fixture.actors.moderator.identity.appUserId,
                type: 'FEEDBACK_COMMENT',
                session_id: null,
                feedback_id: feedbackId,
                comment_id: commentId,
                feedback_status: null,
                is_read: false,
              }),
            ),
          );
          completeIntegrationCheck(evidence, COMMENT, 'persist');
        },
        VOTED,
      );
    },
  );

  test(
    '運営でない利用者がコメントを書いても、誰にも通知はできない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-no-notice-on-unofficial-comment',
          variant: 'no-notice-on-unofficial-comment',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          const result = await withIntegrationRequest(
            fixture.actors.outsider,
            fixture.journal.ownerTag,
            () =>
              createCommentAction(
                feedbackIdOf(fixture),
                '私も欲しいです',
                ulid(),
              ),
          );
          expect(result.success).toBe(true);

          expect(await readAll(fixture)).toEqual(noOne);
          completeIntegrationCheck(evidence, COMMENT, 'persist');
        },
        VOTED,
      );
    },
  );

  test(
    '投稿者が投稿を消すと、その投稿の状態の通知とコメントの通知がすべて消える',
    {
      meta: {
        ledger: {
          caseId: 'notifications-lifecycle-feedback-deleted',
          variant: 'delete-with-notices',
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
          // 削除できるのは受付中の投稿だけなので、状態を変えてから受付中に戻す。
          for (const status of ['IN_PROGRESS', 'NEW']) {
            const changed = await withIntegrationRequest(
              fixture.actors.moderator,
              fixture.journal.ownerTag,
              () => updateStatusAction(feedbackId, status),
            );
            expect(changed.success).toBe(true);
          }
          const commented = await withIntegrationRequest(
            fixture.actors.moderator,
            fixture.journal.ownerTag,
            () => createCommentAction(feedbackId, '対応を始めました', ulid()),
          );
          expect(commented.success).toBe(true);
          const notices = await readNotifications(
            fixture.actors['creator-only'],
          );
          expect(notices.map(({ type }) => type).sort()).toEqual([
            'FEEDBACK_COMMENT',
            'FEEDBACK_STATUS_CHANGED',
            'FEEDBACK_STATUS_CHANGED',
          ]);

          const result = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () => deleteFeedbackAction(feedbackId, false),
          );
          expect(result.success).toBe(true);

          expect(await readAll(fixture)).toEqual(noOne);
          completeIntegrationCheck(evidence, DELETE, 'persist');
        },
        { feedback: { status: 'NEW' } },
      );
    },
  );
});
