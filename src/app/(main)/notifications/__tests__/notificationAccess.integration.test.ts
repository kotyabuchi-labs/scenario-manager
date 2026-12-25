import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { updateStatusAction } from '../../feedback/actions';
import { applyToSessionAction } from '../../sessions/[id]/actions';
import { approveApplicationAction } from '../../sessions/[id]/applications/actions';
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  readNotifications,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { GET } from '@/app/api/notifications/summary/route';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const SUMMARY = 'api:src/app/api/notifications/summary/route.ts#GET';
const SUMMARY_ROUTE = 'route:src/app/api/notifications/summary/route.ts';
const MARK =
  'action:src/app/(main)/notifications/actions.ts#markNotificationReadAction';
const MARK_ALL =
  'action:src/app/(main)/notifications/actions.ts#markAllNotificationsReadAction';
const FEEDBACK = { feedback: { status: 'NEW' } } as const;

type Fixture = NotificationIntegrationFixture;

/** 運営がフィードバックの状態を変え、投稿者（creator-only）あての通知を1件作る。 */
const changeStatus = async (
  fixture: Fixture,
  status: Parameters<typeof updateStatusAction>[1],
) => {
  const { feedback } = fixture;
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  const changed = await withIntegrationRequest(
    fixture.actors.moderator,
    fixture.journal.ownerTag,
    () => updateStatusAction(feedback.feedbackId, status),
  );
  expect(changed.success).toBe(true);
  return feedback.feedbackId;
};

/** 投稿者あての通知を1件作り、その通知を返す。 */
const noticeForCreator = async (fixture: Fixture) => {
  const feedbackId = await changeStatus(fixture, 'IN_PROGRESS');
  const [notice] = await readNotifications(fixture.actors['creator-only']);
  if (isNil(notice)) throw new Error('投稿者あての通知ができていません');
  return { notice, feedbackId };
};

/** 受け手の JWT で読み直した、通知の ID と既読かどうかの組。 */
const readStates = async (fixture: Fixture, kind: NotificationUser) =>
  (await readNotifications(fixture.actors[kind])).map(
    ({ notification_id, type, is_read }) => ({
      notification_id,
      type,
      is_read,
    }),
  );

/** 指定した利用者の JWT で、1件を既読にする Action を呼ぶ。 */
const markAs = (
  fixture: Fixture,
  kind: keyof Fixture['actors'],
  notificationId: string,
) =>
  withIntegrationRequest(fixture.actors[kind], fixture.journal.ownerTag, () =>
    markNotificationReadAction(notificationId),
  );

/** 作成者にセッションの通知、申請者に承認の通知、投稿者（作成者）にフィードバックの通知を作る。 */
const prepareMixedNotices = async (fixture: Fixture) => {
  const { actors, session, journal } = fixture;
  const resource = {
    kind: 'session_participants',
    sessionId: session.sessionId,
    userId: actors.applicant.identity.appUserId,
  } as const;
  await journal.reserve(resource);
  const applied = await withIntegrationRequest(
    actors.applicant,
    journal.ownerTag,
    () =>
      applyToSessionAction(session.sessionId, {
        participantType: 'PLAYER',
        applicationMessage: '参加させてください',
      }),
  );
  expect(applied.success).toBe(true);
  await journal.record(resource);
  const approved = await withIntegrationRequest(
    actors['creator-only'],
    journal.ownerTag,
    () =>
      approveApplicationAction(
        session.sessionId,
        actors.applicant.identity.appUserId,
        'PLAYER',
      ),
  );
  expect(approved.success).toBe(true);
  await changeStatus(fixture, 'IN_PROGRESS');
};

const completeResponse = (
  evidence: Parameters<typeof completeIntegrationCheck>[0],
) => {
  completeIntegrationCheck(evidence, SUMMARY, 'response');
  completeIntegrationCheck(evidence, SUMMARY_ROUTE, 'response');
};

describe.sequential('通知の読み出しの利用者JWT境界', () => {
  test(
    '受け手が要約を読むと、未読の件数と自分あての新しい通知が返る',
    {
      meta: {
        ledger: {
          caseId: 'notifications-summary-read',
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
          const { notice, feedbackId } = await noticeForCreator(fixture);
          const response = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () => GET(),
          );
          expect(response.status).toBe(200);
          expect(response.headers.get('Cache-Control')).toBe(
            'private, no-store',
          );
          expect(await response.json()).toEqual({
            unreadCount: 1,
            latest: [
              expect.objectContaining({
                notification_id: notice.notification_id,
                type: 'FEEDBACK_STATUS_CHANGED',
                is_read: false,
                feedback_status: 'IN_PROGRESS',
                actor: expect.objectContaining({
                  user_id: fixture.actors.moderator.identity.appUserId,
                }),
                feedback: expect.objectContaining({ feedback_id: feedbackId }),
                session: null,
                comment: null,
              }),
            ],
          });
          completeResponse(evidence);
        },
        FEEDBACK,
      );
    },
  );

  test(
    'ログインしていない呼び出しでは、要約も直接の読み出しも通知を1件も返さない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-summary-read-deny',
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
          await noticeForCreator(fixture);
          const response = await withIntegrationRequest(
            fixture.actors.anonymous,
            fixture.journal.ownerTag,
            () => GET(),
          );
          expect(response.status).toBe(401);
          expect(await response.json()).toEqual({
            error: 'ログインが必要です',
          });

          const direct = await fixture.actors.anonymous.client
            .from('notifications')
            .select('*');
          expect(direct.data ?? []).toEqual([]);
          completeIntegrationCheck(evidence, SUMMARY, 'authorization');
          completeIntegrationCheck(evidence, SUMMARY, 'rls');
        },
        FEEDBACK,
      );
    },
  );

  test(
    'ほかの利用者は、要約でも直接の読み出しでも他人あての通知を読めない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-summary-read-deny',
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
          const { notice } = await noticeForCreator(fixture);
          const response = await withIntegrationRequest(
            fixture.actors.outsider,
            fixture.journal.ownerTag,
            () => GET(),
          );
          expect(response.status).toBe(200);
          expect(await response.json()).toEqual({ unreadCount: 0, latest: [] });

          const direct = await fixture.actors.outsider.client
            .from('notifications')
            .select('*')
            .eq('notification_id', notice.notification_id);
          expect(direct.error).toBeNull();
          expect(direct.data).toEqual([]);
          completeIntegrationCheck(evidence, SUMMARY, 'authorization');
          completeIntegrationCheck(evidence, SUMMARY, 'rls');
        },
        FEEDBACK,
      );
    },
  );

  test(
    '受け手が1件を既読にすると、その通知だけが既読になり、ほかの通知は未読のまま残る',
    {
      meta: {
        ledger: {
          caseId: 'notifications-mark-read',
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
          await changeStatus(fixture, 'IN_PROGRESS');
          await changeStatus(fixture, 'NEW');
          const [newer, older] = await readStates(fixture, 'creator-only');
          if (isNil(newer) || isNil(older))
            throw new Error('投稿者あての通知が2件できていません');

          const result = await markAs(
            fixture,
            'creator-only',
            older.notification_id,
          );

          expect(result.success).toBe(true);
          expect(await readStates(fixture, 'creator-only')).toEqual([
            { ...newer, is_read: false },
            { ...older, is_read: true },
          ]);
          completeIntegrationCheck(evidence, MARK, 'persist');
        },
        FEEDBACK,
      );
    },
  );

  /** 他人あての通知を既読にしようとして拒否され、通知が未読のまま残ることを確かめる。 */
  const expectMarkDenied = async (
    context: Parameters<typeof withNotificationIntegrationFixture>[0],
    operator: 'anonymous' | 'outsider',
  ) =>
    withNotificationIntegrationFixture(
      context,
      [{ role: 'operator', actor: operator }],
      async (fixture, evidence) => {
        const { notice } = await noticeForCreator(fixture);

        const result = await markAs(fixture, operator, notice.notification_id);

        expect(result.success).toBe(false);
        expect(await readStates(fixture, 'creator-only')).toEqual([
          {
            notification_id: notice.notification_id,
            type: 'FEEDBACK_STATUS_CHANGED',
            is_read: false,
          },
        ]);
        completeIntegrationCheck(evidence, MARK, 'authorization');
      },
      FEEDBACK,
    );

  test(
    'ログインしていない呼び出しで既読にしようとすると拒否され、通知は未読のまま変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-mark-read-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    (context) => expectMarkDenied(context, 'anonymous'),
  );

  test(
    'ほかの利用者が他人あての通知を既読にしようとすると拒否され、通知は未読のまま変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-mark-read-deny',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    (context) => expectMarkDenied(context, 'outsider'),
  );

  test(
    'UUID でない ID で既読にしようとすると拒否され、通知は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-mark-read-invalid',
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
          const { notice } = await noticeForCreator(fixture);

          const result = await markAs(fixture, 'creator-only', 'not-a-uuid');

          expect(result).toEqual({
            success: false,
            error: { message: '無効な通知IDです' },
          });
          expect(await readStates(fixture, 'creator-only')).toEqual([
            {
              notification_id: notice.notification_id,
              type: 'FEEDBACK_STATUS_CHANGED',
              is_read: false,
            },
          ]);
          completeIntegrationCheck(evidence, MARK, 'validation');
        },
        FEEDBACK,
      );
    },
  );

  test(
    '種類を指定してまとめて既読にすると、本人のその種類の未読だけが既読になり、ほかの種類と他人の通知は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-mark-all-read',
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
          await prepareMixedNotices(fixture);
          const before = await readStates(fixture, 'creator-only');
          const applicantBefore = await readStates(fixture, 'applicant');
          expect(before.map(({ type }) => type).sort()).toEqual([
            'APPLICATION_RECEIVED',
            'FEEDBACK_STATUS_CHANGED',
          ]);
          expect(applicantBefore.length).toBeGreaterThan(0);

          const result = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () => markAllNotificationsReadAction({ category: 'feedback' }),
          );

          expect(result.success).toBe(true);
          expect(await readStates(fixture, 'creator-only')).toEqual(
            before.map((notice) => ({
              ...notice,
              is_read: notice.type === 'FEEDBACK_STATUS_CHANGED',
            })),
          );
          expect(await readStates(fixture, 'applicant')).toEqual(
            applicantBefore,
          );
          completeIntegrationCheck(evidence, MARK_ALL, 'persist');
        },
        FEEDBACK,
      );
    },
  );

  test(
    'ログインしていない呼び出しでまとめて既読にしようとすると拒否され、通知は未読のまま変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-mark-all-read-deny',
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
          const { notice } = await noticeForCreator(fixture);

          const result = await withIntegrationRequest(
            fixture.actors.anonymous,
            fixture.journal.ownerTag,
            () => markAllNotificationsReadAction({ category: 'all' }),
          );

          expect(result).toEqual({
            success: false,
            error: {
              reason: 'unauthenticated',
              message: 'ログインが必要です',
            },
          });
          expect(await readStates(fixture, 'creator-only')).toEqual([
            {
              notification_id: notice.notification_id,
              type: 'FEEDBACK_STATUS_CHANGED',
              is_read: false,
            },
          ]);
          completeIntegrationCheck(evidence, MARK_ALL, 'authorization');
        },
        FEEDBACK,
      );
    },
  );

  test(
    '知らない種類でまとめて既読にしようとすると拒否され、通知は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-mark-all-read-invalid',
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
          const { notice } = await noticeForCreator(fixture);

          const result = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () => markAllNotificationsReadAction({ category: 'scenario' }),
          );

          expect(result).toEqual({
            success: false,
            error: { message: '無効な通知の種類です' },
          });
          expect(await readStates(fixture, 'creator-only')).toEqual([
            {
              notification_id: notice.notification_id,
              type: 'FEEDBACK_STATUS_CHANGED',
              is_read: false,
            },
          ]);
          completeIntegrationCheck(evidence, MARK_ALL, 'validation');
        },
        FEEDBACK,
      );
    },
  );

  test(
    '利用者の JWT で通知を直接作る・既読以外を書き換えることはできず、通知は作られず変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-no-direct-write',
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
          const { notice } = await noticeForCreator(fixture);
          const creator = fixture.actors['creator-only'];
          const before = await readNotifications(creator);

          const inserted = await creator.client.from('notifications').insert({
            recipient_id: creator.identity.appUserId,
            type: 'FEEDBACK_STATUS_CHANGED',
          });
          expect(inserted.error?.code).toBe('42501');

          for (const change of [
            { type: 'FEEDBACK_COMMENT' },
            { recipient_id: fixture.actors.outsider.identity.appUserId },
            { created_at: '2000-01-01T00:00:00Z' },
            { actor_id: null },
            { session_id: fixture.session.sessionId },
            { feedback_id: null },
            { comment_id: null },
            { feedback_status: 'DONE' },
          ] as const) {
            const updated = await creator.client
              .from('notifications')
              .update(change)
              .eq('notification_id', notice.notification_id);
            expect(updated.error?.code).toBe('42501');
          }

          expect(await readNotifications(creator)).toEqual(before);
          completeIntegrationCheck(evidence, MARK, 'rls');
        },
        FEEDBACK,
      );
    },
  );
});
