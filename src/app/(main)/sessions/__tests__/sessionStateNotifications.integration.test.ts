import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { cancelSessionAction, updateSessionPhaseAction } from '../[id]/actions';
import { confirmScheduleTimeBlocksAction } from '../[id]/schedule/confirm/actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  integrationTimeBlocks,
  readIntegrationSchedule,
  readNotifications,
  sessionNotice,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';
import type { Database } from '@/db/types';

const CONFIRM =
  'action:src/app/(main)/sessions/[id]/schedule/confirm/actions.ts#confirmScheduleTimeBlocksAction';
const CANCEL =
  'action:src/app/(main)/sessions/[id]/actions.ts#cancelSessionAction';
const PHASE =
  'action:src/app/(main)/sessions/[id]/actions.ts#updateSessionPhaseAction';

type Fixture = NotificationIntegrationFixture;
type NotificationType = Database['public']['Enums']['notification_type'];

const USERS = [
  'creator-only',
  'keeper-only',
  'applicant',
  'confirmed-player',
  'outsider',
  'moderator',
] as const satisfies readonly NotificationUser[];

/**
 * 受け手それぞれに、操作した人の通知が1件ずつあり、ほかの利用者には1件も無いことを、
 * 利用者ごとのJWTで読み直して確かめる。
 */
const expectNoticesOnlyFor = async (
  fixture: Fixture,
  recipients: readonly NotificationUser[],
  actor: NotificationUser,
  type: NotificationType,
) => {
  const observed = await Promise.all(
    USERS.map(async (kind) => [
      kind,
      await readNotifications(fixture.actors[kind]),
    ]),
  );
  expect(Object.fromEntries(observed)).toEqual(
    Object.fromEntries(
      USERS.map((kind) => [
        kind,
        recipients.includes(kind)
          ? [sessionNotice(fixture, kind, actor, type)]
          : [],
      ]),
    ),
  );
};

const HALF_HOUR = 30 * 60_000;
const WEEK = 7 * 24 * 60 * 60_000;
const BLOCK_LENGTH = 6 * HALF_HOUR;

/** 確定の基準の枠。確定前の fixture は枠を持たないので、1週間後の3時間を使う。 */
const baseTimeBlock = ({ session }: Fixture) => {
  if (!isNil(session.timeBlock)) return session.timeBlock;
  const start = Math.ceil((Date.now() + WEEK) / HALF_HOUR) * HALF_HOUR;
  return {
    startAt: new Date(start).toISOString(),
    endAt: new Date(start + BLOCK_LENGTH).toISOString(),
  };
};

/** 作成者のJWTで、確定の枠を組み直して保存する。 */
const confirmAsCreator = async (fixture: Fixture, days: readonly number[]) => {
  const { actors, session, journal } = fixture;
  const timeBlocks = integrationTimeBlocks(baseTimeBlock(fixture), days);
  const saved = await readIntegrationSchedule(
    actors['creator-only'].client,
    session.sessionId,
  );
  const result = await withIntegrationRequest(
    actors['creator-only'],
    journal.ownerTag,
    () =>
      confirmScheduleTimeBlocksAction(session.sessionId, {
        timeBlocks,
        lastSavedAt: saved.blocks[0]?.updated_at ?? null,
      }),
  );
  expect(result.success).toBe(true);
};

describe.sequential('セッションの状態の通知', () => {
  test(
    '日程を確定すると、確定した参加者それぞれに日程が確定した通知が1件ずつでき、申請中の人と本人にはできない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-date-confirmed',
          variant: 'notify-on-confirm',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          await confirmAsCreator(fixture, [0, 1]);

          await expectNoticesOnlyFor(
            fixture,
            ['keeper-only', 'confirmed-player'],
            'creator-only',
            'DATE_CONFIRMED',
          );
          completeIntegrationCheck(evidence, CONFIRM, 'persist');
        },
        { session: { phase: 'PREPARATION', pendingApplicant: true } },
      );
    },
  );

  test(
    '確定している日程を組み直すと、確定した参加者それぞれに日程が確定した通知がもう1件ずつできる',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-date-confirmed',
          variant: 'notify-on-change',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          await confirmAsCreator(fixture, [2, 3]);

          await expectNoticesOnlyFor(
            fixture,
            ['keeper-only', 'confirmed-player'],
            'creator-only',
            'DATE_CONFIRMED',
          );
          completeIntegrationCheck(evidence, CONFIRM, 'persist');
        },
        {
          session: {
            phase: 'PREPARATION',
            scheduleConfirmed: true,
            pendingApplicant: true,
          },
        },
      );
    },
  );

  test(
    '中止すると、確定した参加者と申請中の人それぞれに中止の通知が1件ずつでき、本人にはできない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-session-cancelled',
          variant: 'notify-on-cancel',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { actors, session, journal } = fixture;
          const result = await withIntegrationRequest(
            actors['creator-only'],
            journal.ownerTag,
            () =>
              cancelSessionAction(session.sessionId, {
                reason: '日程が合いませんでした',
              }),
          );
          expect(result.success).toBe(true);

          await expectNoticesOnlyFor(
            fixture,
            ['keeper-only', 'confirmed-player', 'applicant'],
            'creator-only',
            'SESSION_CANCELLED',
          );
          completeIntegrationCheck(evidence, CANCEL, 'persist');
        },
        { session: { pendingApplicant: true } },
      );
    },
  );

  test(
    '状態の変更で中止にしても、確定した参加者と申請中の人それぞれに中止の通知が1件ずつできる',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-session-cancelled-by-phase',
          variant: 'notify-on-phase-cancel',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          const { actors, session, journal } = fixture;
          const current = await actors['keeper-only'].client
            .from('game_sessions')
            .select('updated_at')
            .eq('game_session_id', session.sessionId)
            .single();
          if (!isNil(current.error) || isNil(current.data))
            throw new Error('利用者JWTによるセッションの観測に失敗しました');
          const expectedUpdatedAt = current.data.updated_at;
          const result = await withIntegrationRequest(
            actors['keeper-only'],
            journal.ownerTag,
            () =>
              updateSessionPhaseAction(
                session.sessionId,
                'CANCELLED',
                expectedUpdatedAt,
              ),
          );
          expect(result.success).toBe(true);

          await expectNoticesOnlyFor(
            fixture,
            ['creator-only', 'confirmed-player', 'applicant'],
            'keeper-only',
            'SESSION_CANCELLED',
          );
          completeIntegrationCheck(evidence, PHASE, 'persist');
        },
        // 日程が確定済みでも、中止で日程が確定した通知を作り直さないことも確かめる
        { session: { scheduleConfirmed: true, pendingApplicant: true } },
      );
    },
  );
});
