import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { updateStatusAction } from '../../feedback/actions';
import { GET } from '../[id]/open/route';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  readNotifications,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const OPEN = 'api:src/app/(main)/notifications/[id]/open/route.ts#GET';
const OPEN_ROUTE = 'route:src/app/(main)/notifications/[id]/open/route.ts';
const FEEDBACK = { feedback: { status: 'NEW' } } as const;

type Fixture = NotificationIntegrationFixture;

/** 運営がフィードバックの状態を2回変え、投稿者（creator-only）あての未読の通知を2件作る。 */
const prepareNotices = async (fixture: Fixture) => {
  const { actors, feedback, journal } = fixture;
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  for (const status of ['IN_PROGRESS', 'NEW'] as const) {
    const changed = await withIntegrationRequest(
      actors.moderator,
      journal.ownerTag,
      () => updateStatusAction(feedback.feedbackId, status),
    );
    expect(changed.success).toBe(true);
  }
  const [newer, older] = await readStates(fixture);
  if (isNil(newer) || isNil(older))
    throw new Error('投稿者あての通知が2件できていません');
  return { newer, older, feedbackId: feedback.feedbackId };
};

/** 投稿者の JWT で読み直した、通知の ID と既読かどうかの組（新しい順）。 */
const readStates = async ({ actors }: Fixture) =>
  (await readNotifications(actors['creator-only'])).map(
    ({ notification_id, is_read }) => ({ notification_id, is_read }),
  );

/** 指定した利用者のブラウザで、OS の通知から URL を開く。 */
const openAs = (
  { actors, journal }: Fixture,
  kind: 'anonymous' | 'creator-only' | 'outsider',
  id: string,
) =>
  withIntegrationRequest(actors[kind], journal.ownerTag, () =>
    GET(new Request(`http://localhost/notifications/${id}/open`), {
      params: Promise.resolve({ id }),
    }),
  );

describe.sequential('OS の通知から開く URL の利用者JWT境界', () => {
  test(
    '受け手が OS の通知から開くと、その通知だけが既読になり、通知の画面の行と同じ先へ移る',
    {
      meta: {
        ledger: {
          caseId: 'notifications-open',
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
          const { newer, older, feedbackId } = await prepareNotices(fixture);

          const response = await openAs(
            fixture,
            'creator-only',
            older.notification_id,
          );

          expect(response.status).toBe(303);
          expect(response.headers.get('Cache-Control')).toBe(
            'private, no-store',
          );
          expect(response.headers.get('Location')).toBe(
            `/feedback/${feedbackId}`,
          );
          expect(await readStates(fixture)).toEqual([
            { ...newer, is_read: false },
            { ...older, is_read: true },
          ]);
          completeIntegrationCheck(evidence, OPEN, 'persist');
          completeIntegrationCheck(evidence, OPEN_ROUTE, 'response');
        },
        FEEDBACK,
      );
    },
  );

  /** 開いても通知の画面へ移るだけで、投稿者あての通知が未読のまま残ることを確かめる。 */
  const expectUnopened = async (
    context: Parameters<typeof withNotificationIntegrationFixture>[0],
    operator: Parameters<typeof openAs>[1],
    aspect: 'authorization' | 'validation',
    idOf: (notice: { notification_id: string }) => string,
  ) =>
    withNotificationIntegrationFixture(
      context,
      [{ role: 'operator', actor: operator }],
      async (fixture, evidence) => {
        const { newer, older } = await prepareNotices(fixture);

        const response = await openAs(fixture, operator, idOf(older));

        expect(response.status).toBe(303);
        expect(response.headers.get('Location')).toBe('/notifications');
        expect(await readStates(fixture)).toEqual([
          { ...newer, is_read: false },
          { ...older, is_read: false },
        ]);
        completeIntegrationCheck(evidence, OPEN, aspect);
      },
      FEEDBACK,
    );

  test(
    'ログインしていない人が開くと、通知の画面へ移り、通知は未読のまま変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-open-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    (context) =>
      expectUnopened(
        context,
        'anonymous',
        'authorization',
        (notice) => notice.notification_id,
      ),
  );

  test(
    'ほかの利用者が他人あての通知を開くと、通知の画面へ移り、通知は未読のまま変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-open-deny',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    (context) =>
      expectUnopened(
        context,
        'outsider',
        'authorization',
        (notice) => notice.notification_id,
      ),
  );

  test(
    'UUID でない ID で開くと、通知の画面へ移り、通知は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-open-invalid',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    (context) =>
      expectUnopened(context, 'creator-only', 'validation', () => 'not-a-uuid'),
  );
});
