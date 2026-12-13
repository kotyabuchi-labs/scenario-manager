import { describe, expect, test } from 'vitest';

import {
  applyToSessionAction,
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
        [{ role: 'operator', kind: 'applicant' }],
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
        [{ role: 'operator', kind: 'applicant' }],
        async (fixture, evidence) => {
          const { actors, session, journal } = fixture;
          await applyAsApplicant(fixture);
          const withdrawn = await withIntegrationRequest(
            actors.applicant,
            journal.ownerTag,
            () =>
              withdrawFromSessionAction(session.sessionId, {
                reason: '予定が合わなくなりました',
              }),
          );
          expect(withdrawn.success).toBe(true);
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
        [{ role: 'operator', kind: 'creator-only' }],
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
        [{ role: 'operator', kind: 'creator-only' }],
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
});
