import { describe, expect, test } from 'vitest';

import {
  requestCharacterSheetsAction,
  updateCharacterSheetAction,
} from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  readNotifications,
  sessionNotice,
  setSessionNotificationsCreatedAt,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import {
  noticesOf,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import {
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const ACTION =
  'action:src/app/(main)/sessions/[id]/actions.ts#requestCharacterSheetsAction';
const RPC = 'rpc:request_character_sheets';
const REGISTERED_SHEET = 'https://example.com/character-sheet';
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const ONE_MINUTE_MS = 60 * 1000;

/** 日本時間で今日が始まる時刻。日本時間の0時は、UTC では前の日の15時。 */
const startOfJstToday = (now: Date) => {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  return new Date(
    Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate()) -
      JST_OFFSET_MS,
  );
};

type Fixture = NotificationIntegrationFixture;

const USERS = [
  'creator-only',
  'keeper-only',
  'applicant',
  'confirmed-player',
  'outsider',
  'moderator',
] as const satisfies readonly NotificationUser[];

/** 利用者ごとのJWTで、キャラシの依頼の通知を読み直す。 */
const readRequests = async (fixture: Fixture) =>
  Object.fromEntries(
    await Promise.all(
      USERS.map(async (kind) => [
        kind,
        (await readNotifications(fixture.actors[kind])).filter(
          ({ type }) => type === 'CHARACTER_SHEET_REQUESTED',
        ),
      ]),
    ),
  );

/** 確定したプレイヤーにだけ、操作した人の依頼が1件あり、ほかの利用者には無い。 */
const expectRequestedOnlyPlayer = async (
  fixture: Fixture,
  actor: NotificationUser,
) => {
  expect(await readRequests(fixture)).toEqual(
    Object.fromEntries(
      USERS.map((kind) => [
        kind,
        kind === 'confirmed-player'
          ? [sessionNotice(fixture, kind, actor, 'CHARACTER_SHEET_REQUESTED')]
          : [],
      ]),
    ),
  );
};

const expectNoRequests = async (fixture: Fixture) => {
  expect(await readRequests(fixture)).toEqual(
    Object.fromEntries(USERS.map((kind) => [kind, []])),
  );
};

/** 利用者のJWTで、キャラシの登録を促すActionを呼ぶ。 */
const request = (
  fixture: Fixture,
  operator: keyof Fixture['actors'],
  sessionId = fixture.session.sessionId,
  isResend = false,
) =>
  withIntegrationRequest(
    fixture.actors[operator],
    fixture.journal.ownerTag,
    () => requestCharacterSheetsAction(sessionId, isResend),
  );

// 申請中のプレイヤーには依頼しないことも確かめる
const UNREGISTERED = { session: { pendingApplicant: true } };
const REGISTERED = {
  session: { pendingApplicant: true, characterSheetUrl: REGISTERED_SHEET },
};

describe.sequential('キャラシの登録を促す', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const) {
    test(
      `${variant}が促すと、キャラシが未登録の確定したプレイヤーにだけ依頼の通知が1件できる`,
      {
        meta: {
          ledger: {
            caseId: 'notifications-create-character-sheet-requested',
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
            expect(await request(fixture, variant)).toEqual({
              success: true,
              data: { status: 'SENT' },
            });
            await expectRequestedOnlyPlayer(fixture, variant);
            // 応答が届かずに送り直したときは、済んだことを成功として返し、依頼を増やさない
            expect(await request(fixture, variant, undefined, true)).toEqual({
              success: true,
              data: { status: 'SENT' },
            });
            await expectRequestedOnlyPlayer(fixture, variant);
            completeIntegrationCheck(evidence, ACTION, 'persist');
            completeIntegrationCheck(evidence, ACTION, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'persist');
          },
          UNREGISTERED,
        );
      },
    );
  }

  const denied = [
    {
      variant: 'anonymous',
      message: 'キャラシの登録を促せませんでした。ログインが必要です',
    },
    {
      variant: 'outsider',
      message:
        'キャラシの登録を促せませんでした。この操作を行う権限がありません',
    },
    {
      variant: 'confirmed-player',
      message:
        'キャラシの登録を促せませんでした。この操作を行う権限がありません',
    },
  ] as const;
  for (const { variant, message } of denied) {
    test(
      `${variant}が促す操作を拒否し、通知を作らない`,
      {
        meta: {
          ledger: {
            caseId: 'notifications-remind-deny',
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
            expect(await request(fixture, variant)).toMatchObject({
              success: false,
              error: { message },
            });
            await expectNoRequests(fixture);
            completeIntegrationCheck(evidence, ACTION, 'authorization');
          },
          UNREGISTERED,
        );
      },
    );
  }

  for (const variant of [
    'anonymous',
    'outsider',
    'confirmed-player',
  ] as const) {
    test(
      `${variant}がRPCを直接呼んでも拒否され、通知は作られない`,
      {
        meta: {
          ledger: {
            caseId: 'notifications-remind-rpc-deny',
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
            const result = await fixture.actors[variant].client.rpc(
              'request_character_sheets',
              { p_session_id: fixture.session.sessionId },
            );
            expect(result.error?.code).toBe('42501');
            await expectNoRequests(fixture);
            completeIntegrationCheck(evidence, RPC, 'authorization');
          },
          UNREGISTERED,
        );
      },
    );
  }

  test(
    '形の正しくないセッションIDを拒否する',
    {
      meta: {
        ledger: {
          caseId: 'notifications-remind-invalid',
          variant: 'invalid-session-id',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          expect(
            await request(fixture, 'creator-only', 'not-a-session-id'),
          ).toMatchObject({
            success: false,
            error: {
              message:
                'キャラシの登録を促せませんでした。無効なセッションIDです',
            },
          });
          await expectNoRequests(fixture);
          completeIntegrationCheck(evidence, ACTION, 'validation');
        },
        UNREGISTERED,
      );
    },
  );

  test(
    '同じ日の2回目は受け付けず、通知は増えない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-remind-once-per-day',
          variant: 'creator-then-keeper',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [
          { role: 'operator', actor: 'creator-only' },
          { role: 'co-operator', actor: 'keeper-only' },
        ],
        async (fixture, evidence) => {
          expect(await request(fixture, 'creator-only')).toEqual({
            success: true,
            data: { status: 'SENT' },
          });
          // 作成者のあとに GM が促しても、同じセッションの同じ日なので受け付けない
          expect(await request(fixture, 'keeper-only')).toEqual({
            success: true,
            data: { status: 'ALREADY_REQUESTED_TODAY' },
          });
          await expectRequestedOnlyPlayer(fixture, 'creator-only');
          completeIntegrationCheck(evidence, ACTION, 'persist');
        },
        UNREGISTERED,
      );
    },
  );

  test(
    '1回目が日本時間の今日なら受け付けず、日本時間の昨日なら受け付ける',
    {
      meta: {
        ledger: {
          caseId: 'notifications-remind-day-boundary',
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
          const { sessionId } = fixture.session;
          expect(await request(fixture, 'creator-only')).toEqual({
            success: true,
            data: { status: 'SENT' },
          });
          // 日本時間の今日の0時1分。UTC の日付では前の日になる
          const today = startOfJstToday(new Date());
          await setSessionNotificationsCreatedAt(
            sessionId,
            'CHARACTER_SHEET_REQUESTED',
            new Date(today.getTime() + ONE_MINUTE_MS),
          );
          expect(await request(fixture, 'creator-only')).toEqual({
            success: true,
            data: { status: 'ALREADY_REQUESTED_TODAY' },
          });
          // 日本時間の昨日の23時59分。UTC の日付は上と同じ日になる
          await setSessionNotificationsCreatedAt(
            sessionId,
            'CHARACTER_SHEET_REQUESTED',
            new Date(today.getTime() - ONE_MINUTE_MS),
          );
          expect(await request(fixture, 'creator-only')).toEqual({
            success: true,
            data: { status: 'SENT' },
          });
          const requests = await readRequests(fixture);
          expect(requests['confirmed-player']).toHaveLength(2);
          expect(
            USERS.filter((kind) => kind !== 'confirmed-player').flatMap(
              (kind) => requests[kind] ?? [],
            ),
          ).toEqual([]);
          completeIntegrationCheck(evidence, ACTION, 'persist');
        },
        UNREGISTERED,
      );
    },
  );

  test(
    '作成者と GM が同時に促しても、依頼の通知は1件しかできない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-remind-concurrent',
          variant: 'creator-and-keeper',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [
          { role: 'operator', actor: 'creator-only' },
          { role: 'co-operator', actor: 'keeper-only' },
        ],
        async (fixture, evidence) => {
          const results = await Promise.all(
            (['creator-only', 'keeper-only'] as const).map((kind) =>
              fixture.actors[kind].client.rpc('request_character_sheets', {
                p_session_id: fixture.session.sessionId,
              }),
            ),
          );
          expect(results.map(({ error }) => error)).toEqual([null, null]);
          expect(results.map(({ data }) => data).toSorted()).toEqual([
            'ALREADY_REQUESTED_TODAY',
            'SENT',
          ]);
          const requests = await readNotifications(
            fixture.actors['confirmed-player'],
          );
          expect(
            requests.filter(({ type }) => type === 'CHARACTER_SHEET_REQUESTED'),
          ).toHaveLength(1);
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
        UNREGISTERED,
      );
    },
  );

  test(
    '未登録のプレイヤーがいないと受け付けず、その日の1回も使わない',
    {
      meta: {
        ledger: {
          caseId: 'notifications-remind-no-targets',
          variant: 'registered-sheet',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [
          { role: 'operator', actor: 'creator-only' },
          { role: 'co-operator', actor: 'confirmed-player' },
        ],
        async (fixture, evidence) => {
          expect(await request(fixture, 'creator-only')).toEqual({
            success: true,
            data: { status: 'NO_PENDING_PLAYERS' },
          });
          await expectNoRequests(fixture);

          // プレイヤーがキャラシを外すと、同じ日でも促せる
          const cleared = await withIntegrationRequest(
            fixture.actors['confirmed-player'],
            fixture.journal.ownerTag,
            () => updateCharacterSheetAction(fixture.session.sessionId, ''),
          );
          expect(cleared.success).toBe(true);
          expect(await request(fixture, 'creator-only')).toEqual({
            success: true,
            data: { status: 'SENT' },
          });
          await expectRequestedOnlyPlayer(fixture, 'creator-only');
          completeIntegrationCheck(evidence, ACTION, 'persist');
        },
        REGISTERED,
      );
    },
  );

  test(
    'キャラシが未登録のプレイヤーが2人いると、それぞれに依頼の通知が1件ずつでき、登録済みの人と促した本人にはできない',
    {
      meta: {
        ledger: {
          caseId: 'session-remind-each-player',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const NAME = '登録済みの人もいる卓';
      const OWN = '促した人も未登録の卓';
      await withSessions(
        context,
        'keeper-only',
        [
          {
            session_name: NAME,
            participants: [
              KEEPER,
              PLAYER,
              participant('outsider'),
              participant('creator-only'),
            ],
          },
          {
            session_name: OWN,
            participants: [KEEPER, PLAYER, participant('creator-only')],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, as } = sessionReader(fixture, NAME);
          expect(
            await as('creator-only', () =>
              updateCharacterSheetAction(sessionId, REGISTERED_SHEET),
            ),
          ).toMatchObject({ success: true });

          expect(
            await as('keeper-only', () =>
              requestCharacterSheetsAction(sessionId),
            ),
          ).toEqual({ success: true, data: { status: 'SENT' } });

          for (const actor of ['confirmed-player', 'outsider'] as const)
            expect(await noticesOf(fixture, NAME, actor), actor).toEqual([
              expect.objectContaining({ type: 'CHARACTER_SHEET_REQUESTED' }),
            ]);
          for (const actor of ['creator-only', 'keeper-only'] as const)
            expect(await noticesOf(fixture, NAME, actor), actor).toEqual([]);

          // 促した本人は、キャラシが未登録のプレイヤーでも依頼を受け取らない
          const own = sessionReader(fixture, OWN);
          expect(
            await own.as('creator-only', () =>
              requestCharacterSheetsAction(own.sessionId),
            ),
          ).toEqual({ success: true, data: { status: 'SENT' } });
          expect(await noticesOf(fixture, OWN, 'confirmed-player')).toEqual([
            expect.objectContaining({ type: 'CHARACTER_SHEET_REQUESTED' }),
          ]);
          expect(await noticesOf(fixture, OWN, 'creator-only')).toEqual([]);
          completeIntegrationCheck(evidence, ACTION, 'persist');
        },
      );
    },
  );

  test(
    '同じ日でも、別のセッションでは促せる',
    {
      meta: {
        ledger: {
          caseId: 'session-remind-per-session',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const NAMES = ['先に促す卓', '続けて促す卓'];
      await withSessions(
        context,
        'keeper-only',
        NAMES.map((session_name) => ({
          session_name,
          participants: [KEEPER, PLAYER],
        })),
        async (fixture, evidence) => {
          for (const name of NAMES) {
            const { sessionId, as } = sessionReader(fixture, name);
            expect(
              await as('keeper-only', () =>
                requestCharacterSheetsAction(sessionId),
              ),
              name,
            ).toEqual({ success: true, data: { status: 'SENT' } });
          }
          for (const name of NAMES)
            expect(
              await noticesOf(fixture, name, 'confirmed-player'),
              name,
            ).toEqual([
              expect.objectContaining({ type: 'CHARACTER_SHEET_REQUESTED' }),
            ]);
          completeIntegrationCheck(evidence, ACTION, 'persist');
        },
      );
    },
  );
});
