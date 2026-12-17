import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import {
  applyToSessionAction,
  cancelApplicationAction,
  withdrawFromSessionAction,
} from '../[id]/actions';
import { approveApplicationAction } from '../[id]/applications/actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  readNotifications,
  readOtherUsersNotifications,
  sessionNotice,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const APPLY =
  'action:src/app/(main)/sessions/[id]/actions.ts#applyToSessionAction';
const CANCEL =
  'action:src/app/(main)/sessions/[id]/actions.ts#cancelApplicationAction';
const WITHDRAW =
  'action:src/app/(main)/sessions/[id]/actions.ts#withdrawFromSessionAction';
const APPROVE =
  'action:src/app/(main)/sessions/[id]/applications/actions.ts#approveApplicationAction';

type Fixture = NotificationIntegrationFixture;

/** 受け手のほかの利用者には、通知が1件も無いことを確かめる。 */
const expectNoNotificationsExcept = async (
  fixture: Fixture,
  recipient: NotificationUser,
) =>
  expect(await readOtherUsersNotifications(fixture.actors, recipient)).toEqual(
    [],
  );

/** 申請者の JWT で申請し、成功したことを確かめる。 */
const requestApplication = async ({ actors, session, journal }: Fixture) => {
  const result = await withIntegrationRequest(
    actors.applicant,
    journal.ownerTag,
    () =>
      applyToSessionAction(session.sessionId, {
        participantType: 'PLAYER',
        applicationMessage: '参加させてください',
      }),
  );
  expect(result.success).toBe(true);
};

/** 初めての申請。申請の行は Action が作るので、fixture の journal に予約してから記録する。 */
const applyAsApplicant = async (fixture: Fixture) => {
  const { actors, session, journal } = fixture;
  const resource = {
    kind: 'session_participants',
    sessionId: session.sessionId,
    userId: actors.applicant.identity.appUserId,
  } as const;
  await journal.reserve(resource);
  await requestApplication(fixture);
  await journal.record(resource);
};

/** 指定した利用者の JWT で辞退し、成功したことを確かめる。 */
const withdrawAs = async (
  { actors, session, journal }: Fixture,
  kind: Extract<NotificationUser, 'applicant' | 'confirmed-player'>,
) => {
  const result = await withIntegrationRequest(
    actors[kind],
    journal.ownerTag,
    () =>
      withdrawFromSessionAction(session.sessionId, {
        reason: '予定が合わなくなりました',
      }),
  );
  expect(result.success).toBe(true);
};

/** 作成者の JWT で、申請者の参加者の行の状態を読む。行が無ければ空の配列。 */
const applicantStatuses = async ({ actors, session }: Fixture) => {
  const result = await actors['creator-only'].client
    .from('session_participants')
    .select('participant_status')
    .eq('session_id', session.sessionId)
    .eq('user_id', actors.applicant.identity.appUserId);
  if (!isNil(result.error) || isNil(result.data))
    throw new Error('利用者JWTによる参加者の観測に失敗しました');
  return result.data.map(({ participant_status }) => participant_status);
};

/** どの利用者にも通知が1件も無いことを確かめる。 */
const expectNoNotifications = async (fixture: Fixture) => {
  expect(await readNotifications(fixture.actors['creator-only'])).toEqual([]);
  await expectNoNotificationsExcept(fixture, 'creator-only');
};

/** 作成者あての、申請者が操作した参加申請が届いた通知の形。 */
const applicationReceived = (fixture: Fixture) =>
  sessionNotice(fixture, 'creator-only', 'applicant', 'APPLICATION_RECEIVED');

/** 作成者の JWT で申請者を承認し、成功したことを確かめる。 */
const approveAsCreator = async ({ actors, session, journal }: Fixture) => {
  const result = await withIntegrationRequest(
    actors['creator-only'],
    journal.ownerTag,
    () =>
      approveApplicationAction(
        session.sessionId,
        actors.applicant.identity.appUserId,
      ),
  );
  expect(result.success).toBe(true);
};

describe.sequential('参加の出来事の通知', () => {
  test(
    'プレイヤーが参加を申請すると、作成者に参加申請が届いた通知が1件できる',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-application-received',
          variant: 'notify-creator',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'applicant' }],
        async (fixture, evidence) => {
          const { actors } = fixture;
          await applyAsApplicant(fixture);

          expect(await readNotifications(actors['creator-only'])).toEqual([
            applicationReceived(fixture),
          ]);
          await expectNoNotificationsExcept(fixture, 'creator-only');
          completeIntegrationCheck(evidence, APPLY, 'persist');
        },
      );
    },
  );

  test(
    '辞退した申請者がもう一度申請すると、作成者に参加申請が届いた通知がもう1件できる',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-application-received',
          variant: 'notify-creator-on-reapply',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'applicant' }],
        async (fixture, evidence) => {
          const { actors } = fixture;
          await applyAsApplicant(fixture);
          await withdrawAs(fixture, 'applicant');
          // 2回目は同じ行を PENDING に戻すだけなので、journal には記録し直さない
          await requestApplication(fixture);

          // 申請中の辞退では通知を作らないので、2件とも参加申請の通知になる
          expect(await readNotifications(actors['creator-only'])).toEqual([
            applicationReceived(fixture),
            applicationReceived(fixture),
          ]);
          await expectNoNotificationsExcept(fixture, 'creator-only');
          completeIntegrationCheck(evidence, APPLY, 'persist');
        },
      );
    },
  );

  test(
    '日程が確定したセッションで申請を承認すると、申請者に申請が承認された通知が1件できる',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-application-approved',
          variant: 'schedule-confirmed',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          await approveAsCreator(fixture);

          expect(await readNotifications(fixture.actors.applicant)).toEqual([
            sessionNotice(
              fixture,
              'applicant',
              'creator-only',
              'APPLICATION_APPROVED',
            ),
          ]);
          await expectNoNotificationsExcept(fixture, 'applicant');
          completeIntegrationCheck(evidence, APPROVE, 'persist');
        },
        { session: { pendingApplicant: true, scheduleConfirmed: true } },
      );
    },
  );

  test(
    '日程が調整中のセッションで申請を承認すると、申請者にスケジュールの提出の依頼だけが1件できる',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-schedule-requested-on-approval',
          variant: 'schedule-adjusting',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          await approveAsCreator(fixture);

          // 申請が承認された通知は作らない
          expect(await readNotifications(fixture.actors.applicant)).toEqual([
            sessionNotice(
              fixture,
              'applicant',
              'creator-only',
              'SCHEDULE_REQUESTED_ON_APPROVAL',
            ),
          ]);
          await expectNoNotificationsExcept(fixture, 'applicant');
          completeIntegrationCheck(evidence, APPROVE, 'persist');
        },
        { session: { pendingApplicant: true, scheduleConfirmed: false } },
      );
    },
  );

  test(
    '確定した参加者が辞退すると、作成者に辞退の通知が1件できる',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-participant-withdrawn',
          variant: 'notify-creator-on-withdrawal',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        async (fixture, evidence) => {
          await withdrawAs(fixture, 'confirmed-player');

          expect(
            await readNotifications(fixture.actors['creator-only']),
          ).toEqual([
            sessionNotice(
              fixture,
              'creator-only',
              'confirmed-player',
              'PARTICIPANT_WITHDRAWN',
            ),
          ]);
          await expectNoNotificationsExcept(fixture, 'creator-only');
          completeIntegrationCheck(evidence, WITHDRAW, 'persist');
        },
      );
    },
  );

  test(
    '承認される前の申請を取り下げても、どの利用者にも通知はできない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-no-notice-on-cancel',
          variant: 'no-notice-on-cancel',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'applicant' }],
        async (fixture, evidence) => {
          const { actors, session, journal } = fixture;
          const result = await withIntegrationRequest(
            actors.applicant,
            journal.ownerTag,
            () => cancelApplicationAction(session.sessionId, {}),
          );
          expect(result.success).toBe(true);
          // 申請の行は消える
          expect(await applicantStatuses(fixture)).toEqual([]);

          await expectNoNotifications(fixture);
          completeIntegrationCheck(evidence, CANCEL, 'persist');
        },
        { session: { pendingApplicant: true } },
      );
    },
  );

  test(
    '承認される前の申請者が辞退しても、どの利用者にも通知はできない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-no-notice-on-pending-withdrawal',
          variant: 'no-notice-on-pending-withdrawal',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'applicant' }],
        async (fixture, evidence) => {
          await withdrawAs(fixture, 'applicant');
          // 申請の行は残り、辞退した状態になる
          expect(await applicantStatuses(fixture)).toEqual(['WITHDRAWN']);

          await expectNoNotifications(fixture);
          completeIntegrationCheck(evidence, WITHDRAW, 'persist');
        },
        { session: { pendingApplicant: true } },
      );
    },
  );

  test(
    '申請で作られた通知は、未読の状態で始まる',
    {
      meta: {
        ledger: {
          caseId: 'notifications-create-unread-on-create',
          variant: 'unread-on-create',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'applicant' }],
        async (fixture, evidence) => {
          await applyAsApplicant(fixture);

          const notifications = await readNotifications(
            fixture.actors['creator-only'],
          );
          expect(notifications).toEqual([applicationReceived(fixture)]);
          expect(notifications.map(({ is_read }) => is_read)).toEqual([false]);
          completeIntegrationCheck(evidence, APPLY, 'persist');
        },
      );
    },
  );
});
