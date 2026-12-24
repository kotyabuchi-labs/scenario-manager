import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';
import { z } from 'zod';

import {
  createCommentAction,
  updateStatusAction,
} from '../../feedback/actions';
import { withdrawFromSessionAction } from '../../sessions/[id]/actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  readIntegrationConnection,
  withNotificationIntegrationFixture,
  withUserRowRemoved,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { GET } from '@/app/api/notifications/summary/route';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';
import type { Database } from '@/db/types';

const SUMMARY = 'api:src/app/api/notifications/summary/route.ts#GET';
const MINUTE = 60_000;
const RETENTION = 180 * 24 * 60 * MINUTE;

const summarySchema = z.object({
  unreadCount: z.number(),
  latest: z.array(z.object({ type: z.string() })),
});

type Fixture = NotificationIntegrationFixture;
type NoticeInsert = Database['public']['Tables']['notifications']['Insert'];

/** 利用者の権限を通さずに、fixture のセッションの通知を作り、その ID を返す。 */
const insertNotices = async (
  { actors, session }: Fixture,
  recipient: NotificationUser,
  notices: readonly Pick<NoticeInsert, 'is_read' | 'created_at'>[],
) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('notifications')
    .insert(
      notices.map((notice) => ({
        recipient_id: actors[recipient].identity.appUserId,
        actor_id: actors.moderator.identity.appUserId,
        type: 'APPLICATION_APPROVED' as const,
        session_id: session.sessionId,
        ...notice,
      })),
    )
    .select('notification_id');
  if (isNil(data)) throw error;
  return data.map(({ notification_id }) => notification_id);
};

/** 利用者の権限を通さずに、受け手あての通知の ID を読む。見えないだけの通知と消えた通知を分けるため。 */
const storedNoticeIds = async ({ actors }: Fixture, kind: NotificationUser) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('notifications')
    .select('notification_id')
    .eq('recipient_id', actors[kind].identity.appUserId);
  if (isNil(data)) throw error;
  return data.map(({ notification_id }) => notification_id).sort();
};

/** 受け手がベルの要約を開いたときの、未読の件数と通知の種類。 */
const openSummary = async (fixture: Fixture, kind: NotificationUser) => {
  const response = await withIntegrationRequest(
    fixture.actors[kind],
    fixture.journal.ownerTag,
    () => GET(),
  );
  expect(response.status).toBe(200);
  const { unreadCount, latest } = summarySchema.parse(await response.json());
  return { unreadCount, types: latest.map(({ type }) => type).sort() };
};

/** 指定した利用者の JWT で操作し、成功したことを確かめる。 */
const succeedAs = async (
  { actors, journal }: Fixture,
  kind: NotificationUser,
  operation: () => Promise<{ success: boolean }>,
) => {
  const result = await withIntegrationRequest(
    actors[kind],
    journal.ownerTag,
    operation,
  );
  expect(result.success).toBe(true);
};

/** 作成者あてに、セッションの辞退・投稿の状態・公式のコメントの通知を1件ずつ作る。 */
const prepareCreatorNotices = async (fixture: Fixture) => {
  const { feedback, session } = fixture;
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  await succeedAs(fixture, 'confirmed-player', () =>
    withdrawFromSessionAction(session.sessionId, {
      reason: '予定が合わなくなりました',
    }),
  );
  await succeedAs(fixture, 'moderator', () =>
    updateStatusAction(feedback.feedbackId, 'IN_PROGRESS'),
  );
  await succeedAs(fixture, 'moderator', () =>
    createCommentAction(feedback.feedbackId, '対応を始めました'),
  );
  expect(await openSummary(fixture, 'creator-only')).toEqual({
    unreadCount: 3,
    types: [
      'FEEDBACK_COMMENT',
      'FEEDBACK_STATUS_CHANGED',
      'PARTICIPANT_WITHDRAWN',
    ],
  });
  return feedback.feedbackId;
};

describe.sequential('通知が消えるとき', () => {
  test(
    'セッションが削除されると、そのセッションの通知だけがすべて消える',
    {
      meta: {
        ledger: {
          caseId: 'notifications-lifecycle-target-deleted',
          variant: 'session-deleted',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          await prepareCreatorNotices(fixture);
          expect(await storedNoticeIds(fixture, 'keeper-only')).toHaveLength(1);

          const removed = await createIntegrationAdminClient()
            .from('game_sessions')
            .delete()
            .eq('game_session_id', fixture.session.sessionId);
          expect(removed.error).toBeNull();

          expect(await openSummary(fixture, 'creator-only')).toEqual({
            unreadCount: 2,
            types: ['FEEDBACK_COMMENT', 'FEEDBACK_STATUS_CHANGED'],
          });
          expect(await storedNoticeIds(fixture, 'keeper-only')).toEqual([]);
          completeIntegrationCheck(evidence, SUMMARY, 'response');
        },
        { feedback: { status: 'NEW' } },
      );
    },
  );

  test(
    'コメントが削除されると、そのコメントの通知だけが消える',
    {
      meta: {
        ledger: {
          caseId: 'notifications-lifecycle-target-deleted',
          variant: 'comment-deleted',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const feedbackId = await prepareCreatorNotices(fixture);

          const removed = await createIntegrationAdminClient()
            .from('feedback_comments')
            .delete()
            .eq('feedback_id', feedbackId);
          expect(removed.error).toBeNull();

          expect(await openSummary(fixture, 'creator-only')).toEqual({
            unreadCount: 2,
            types: ['FEEDBACK_STATUS_CHANGED', 'PARTICIPANT_WITHDRAWN'],
          });
          completeIntegrationCheck(evidence, SUMMARY, 'response');
        },
        { feedback: { status: 'NEW' } },
      );
    },
  );

  test(
    '利用者が削除されると、その利用者あての通知はすべて消え、ほかの利用者あての通知は残る',
    {
      meta: {
        ledger: {
          caseId: 'notifications-lifecycle-recipient-deleted',
          variant: 'recipient-deleted',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          await insertNotices(fixture, 'outsider', [
            { is_read: false },
            { is_read: true },
          ]);
          const kept = await insertNotices(fixture, 'applicant', [
            { is_read: false },
          ]);
          expect(await openSummary(fixture, 'outsider')).toMatchObject({
            unreadCount: 1,
            types: ['APPLICATION_APPROVED', 'APPLICATION_APPROVED'],
          });

          await withUserRowRemoved(
            fixture.actors.outsider.identity.appUserId,
            async () => {
              expect(await storedNoticeIds(fixture, 'outsider')).toEqual([]);
              expect(await storedNoticeIds(fixture, 'applicant')).toEqual(kept);
            },
          );

          expect(await openSummary(fixture, 'outsider')).toEqual({
            unreadCount: 0,
            types: [],
          });
          completeIntegrationCheck(evidence, SUMMARY, 'response');
        },
      );
    },
  );

  test(
    '毎日の削除の処理は、作られてから180日を過ぎた通知だけを、既読・未読を問わず消す',
    {
      meta: {
        ledger: {
          caseId: 'notifications-lifecycle-retention',
          variant: 'expired-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          const createdBefore = (elapsed: number) =>
            new Date(Date.now() - elapsed).toISOString();
          await insertNotices(fixture, 'outsider', [
            { is_read: false, created_at: createdBefore(RETENTION + MINUTE) },
            { is_read: true, created_at: createdBefore(RETENTION + MINUTE) },
          ]);
          const kept = await insertNotices(fixture, 'outsider', [
            { is_read: false, created_at: createdBefore(RETENTION - MINUTE) },
            { is_read: true, created_at: createdBefore(RETENTION - MINUTE) },
          ]);

          // 内部の関数なので生成した型には無い。毎日動かす job は environmentCatalog が確かめる
          const { manifest, serviceRoleKey } = readIntegrationConnection();
          const purged = await createClient(manifest.apiUrl, serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          }).rpc('purge_expired_notifications');
          expect(purged.error).toBeNull();

          expect(await storedNoticeIds(fixture, 'outsider')).toEqual(
            kept.sort(),
          );
          expect(await openSummary(fixture, 'outsider')).toMatchObject({
            unreadCount: 1,
          });
          completeIntegrationCheck(evidence, SUMMARY, 'response');
        },
      );
    },
  );
});
