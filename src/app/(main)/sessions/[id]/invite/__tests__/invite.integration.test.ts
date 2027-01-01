import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { removeParticipantAction } from '../../actions';
import { getInviteCandidatesAction, inviteToSessionAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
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
import { buildNotificationView } from '@/app/(main)/notifications/buildNotificationView';
import { setFollowAction } from '@/app/(main)/users/[id]/follow/actions';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';

const ACTIONS = 'action:src/app/(main)/sessions/[id]/invite/actions.ts';
const INVITE = `${ACTIONS}#inviteToSessionAction`;
const CANDIDATES = `${ACTIONS}#getInviteCandidatesAction`;
const INVITE_RPC = 'rpc:invite_to_session';
const INVITED_RPC = 'rpc:get_session_invited_user_ids';
const NAME = '卓';
const NO_PERMISSION = 'この操作を行う権限がありません';
const NO_ONE_INVITED =
  '選んだ利用者は、すでに招待されているか、参加しています。開き直して確かめてください';
const LINK_ONLY = { visibility: 'LINK_ONLY' } as const;

type Person = Exclude<Actor, 'anonymous'>;

const idOf = ({ actors }: ScenarioSearchIntegrationFixture, person: Person) =>
  actors[person].identity.appUserId;

const invite = (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
  actor: Actor,
  targets: readonly Person[],
  isResend = false,
) => {
  const { sessionId, as } = sessionReader(fixture, name);
  return as(actor, () =>
    inviteToSessionAction(
      sessionId,
      { userIds: targets.map((target) => idOf(fixture, target)) },
      isResend,
    ),
  );
};

/** 画面を通さずに、本人の JWT で DB の関数を直接呼ぶ。 */
const inviteDirectly = (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
  actor: Actor,
  targets: readonly Person[],
) =>
  fixture.actors[actor].client.rpc('invite_to_session', {
    p_session_id: sessionReader(fixture, name).sessionId,
    p_user_ids: targets.map((target) => idOf(fixture, target)),
  });

describe.sequential('アプリの中での招待の規則', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者が招待すると、招待された人に通知が1件だけ届き、参加は変わらない（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-invite', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [{ session_name: NAME, participants: [KEEPER], ...LINK_ONLY }],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            const initial = await read();
            const outsiderId = idOf(fixture, 'outsider');

            expect(await invite(fixture, NAME, variant, ['outsider'])).toEqual({
              success: true,
              data: 1,
            });
            // 招待された人は、募集の行を一覧の読み出しでは読めないが、名前が分かり、募集の詳細へ移れる
            const notices = await noticesOf(fixture, NAME, 'outsider');
            expect(notices).toEqual([
              expect.objectContaining({
                type: 'SESSION_INVITED',
                session: null,
                left_session_name: NAME,
                actor: expect.objectContaining({
                  user_id: idOf(fixture, variant),
                }),
              }),
            ]);
            expect(
              notices.map((item) => buildNotificationView(item)?.href),
            ).toEqual([`/recruitments/${sessionId}`]);
            expect(await read()).toEqual(initial);
            completeIntegrationCheck(evidence, INVITE, 'persist');
            completeIntegrationCheck(evidence, INVITE_RPC, 'persist');

            const playerId = idOf(fixture, 'confirmed-player');
            for (const [follower, followeeId] of [
              [variant, playerId],
              ['outsider', idOf(fixture, variant)],
            ] as const)
              expect(
                await as(follower, () => setFollowAction(followeeId, true)),
              ).toMatchObject({ success: true });
            // 主催者のどちらが開いても、招待済みと分かる。候補は開いた人がフォローしている人だけで、開いた人がフォローしていないフォロワーは入らない
            for (const actor of ['creator-only', 'keeper-only'] as const)
              expect(
                await as(actor, () => getInviteCandidatesAction(sessionId)),
              ).toMatchObject({
                success: true,
                data: {
                  following: actor === variant ? [{ user_id: playerId }] : [],
                  invitedUserIds: [outsiderId],
                },
              });
            completeIntegrationCheck(evidence, CANDIDATES, 'response');
            completeIntegrationCheck(evidence, INVITED_RPC, 'response');

            // もう一度招待しても、別の主催者が同時に招待しても増えない
            expect(await invite(fixture, NAME, variant, ['outsider'])).toEqual({
              success: false,
              error: { message: NO_ONE_INVITED },
            });
            // 応答が届かずに送り直したときは、届いている招待を成功として返す
            expect(
              await invite(fixture, NAME, variant, ['outsider'], true),
            ).toEqual({ success: true, data: 1 });
            expect(
              await Promise.all(
                (['creator-only', 'keeper-only'] as const).map((actor) =>
                  inviteDirectly(fixture, NAME, actor, [
                    'outsider',
                    'outsider',
                  ]),
                ),
              ),
            ).toMatchObject([
              { data: 0, error: null },
              { data: 0, error: null },
            ]);
            expect(await noticesOf(fixture, NAME, 'outsider')).toEqual(notices);
            expect(await read()).toEqual(initial);
            completeIntegrationCheck(evidence, INVITE, 'validation');
            completeIntegrationCheck(evidence, INVITE_RPC, 'validation');
          },
        );
      },
    );

  test(
    '2人の主催者が同時に同じ人を招待しても、届く通知は1件になる',
    {
      meta: {
        ledger: {
          caseId: 'session-invite-race',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [{ session_name: NAME, participants: [KEEPER], ...LINK_ONLY }],
        async (fixture, evidence) => {
          const invited = await Promise.all(
            (
              [
                'creator-only',
                'keeper-only',
                'creator-only',
                'keeper-only',
              ] as const
            ).map((actor) =>
              inviteDirectly(fixture, NAME, actor, ['outsider']),
            ),
          );
          expect(invited.map(({ error }) => error)).toEqual(
            Array(4).fill(null),
          );
          expect(invited.map(({ data }) => data).sort()).toEqual([0, 0, 0, 1]);
          expect(await noticesOf(fixture, NAME, 'outsider')).toHaveLength(1);
          completeIntegrationCheck(evidence, INVITE_RPC, 'atomicity');
        },
      );
    },
  );

  test(
    '主催者と、申請中・確定の参加者には届かず、辞退した人には届く',
    {
      meta: {
        ledger: {
          caseId: 'session-invite-members',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [
          {
            session_name: '参加中',
            participants: [
              KEEPER,
              PLAYER,
              participant('outsider', 'PLAYER', 'PENDING'),
            ],
            ...LINK_ONLY,
          },
          {
            session_name: '辞退済み',
            // 参加の行が辞退済みでも、GM のままなら主催者として除く
            participants: [
              participant('keeper-only', 'KEEPER', 'WITHDRAWN'),
              participant('outsider', 'PLAYER', 'WITHDRAWN'),
            ],
            ...LINK_ONLY,
          },
          {
            session_name: '作成者が外れた',
            participants: [KEEPER, participant('creator-only')],
            ...LINK_ONLY,
          },
        ],
        async (fixture, evidence) => {
          const everyone = [
            'creator-only',
            'keeper-only',
            'confirmed-player',
            'outsider',
          ] as const;
          const { read } = sessionReader(fixture, '参加中');
          const initial = await read();
          expect(
            await invite(fixture, '参加中', 'creator-only', everyone),
          ).toEqual({ success: false, error: { message: NO_ONE_INVITED } });
          for (const actor of everyone)
            expect(await noticesOf(fixture, '参加中', actor), actor).toEqual(
              [],
            );
          expect(await read()).toEqual(initial);

          expect(
            await invite(fixture, '辞退済み', 'keeper-only', [
              'creator-only',
              'keeper-only',
              'outsider',
            ]),
          ).toEqual({ success: true, data: 1 });
          expect(await noticesOf(fixture, '辞退済み', 'outsider')).toHaveLength(
            1,
          );

          // GM に外された作成者は、GM がいる間は主催者でないので、招待が届く
          const left = sessionReader(fixture, '作成者が外れた');
          expect(
            await left.as('keeper-only', () =>
              removeParticipantAction(
                left.sessionId,
                idOf(fixture, 'creator-only'),
                { message: '' },
              ),
            ),
          ).toMatchObject({ success: true });
          expect(
            await invite(fixture, '作成者が外れた', 'keeper-only', [
              'creator-only',
              'keeper-only',
            ]),
          ).toEqual({ success: true, data: 1 });
          expect(
            await noticesOf(fixture, '作成者が外れた', 'creator-only'),
          ).toContainEqual(
            expect.objectContaining({
              type: 'SESSION_INVITED',
              actor: expect.objectContaining({
                user_id: idOf(fixture, 'keeper-only'),
              }),
            }),
          );
          expect(
            await noticesOf(fixture, '作成者が外れた', 'keeper-only'),
          ).toEqual([]);

          // 画面を通さない呼び出しでも、1回に届けられる人数に上限がある
          const { sessionId } = sessionReader(fixture, '辞退済み');
          const { error } = await fixture.actors['creator-only'].client.rpc(
            'invite_to_session',
            {
              p_session_id: sessionId,
              p_user_ids: Array.from({ length: 51 }, () => ulid()),
            },
          );
          expect(error?.code).toBe('22023');
          completeIntegrationCheck(evidence, INVITE, 'validation');
          completeIntegrationCheck(evidence, INVITE_RPC, 'validation');
        },
      );
    },
  );

  test(
    'URL を知っている人だけの募集中のセッションでなければ、招待を受け付けず、通知は届かない',
    {
      meta: {
        ledger: {
          caseId: 'session-invite-state',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const sessions = [
        { session_name: '全体公開', visibility: 'PUBLIC' },
        { session_name: 'フォロワーのみ', visibility: 'FOLLOWERS_ONLY' },
        ...(
          ['PREPARATION', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const
        ).map((session_phase) => ({
          session_name: session_phase,
          session_phase,
          ...LINK_ONLY,
        })),
      ] as const;
      await withSessions(
        context,
        'creator-only',
        sessions.map((session) => ({ ...session, participants: [KEEPER] })),
        async (fixture, evidence) => {
          for (const { session_name: name } of sessions) {
            expect(
              await invite(fixture, name, 'creator-only', ['outsider']),
              name,
            ).toEqual({
              success: false,
              error: { message: '今の状態ではこの操作はできません' },
            });
            expect(
              (await inviteDirectly(fixture, name, 'keeper-only', ['outsider']))
                .error?.code,
              name,
            ).toBe('PT409');
            expect(await noticesOf(fixture, name, 'outsider'), name).toEqual(
              [],
            );
          }
          completeIntegrationCheck(evidence, INVITE, 'validation');
          completeIntegrationCheck(evidence, INVITE_RPC, 'validation');
        },
      );
    },
  );

  for (const { variant, message } of [
    { variant: 'anonymous', message: 'ログインが必要です' },
    { variant: 'outsider', message: NO_PERMISSION },
    { variant: 'confirmed-player', message: NO_PERMISSION },
  ] as const)
    test(
      `主催者でない人は招待できず、招待済みの人も分からない（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-invite-denied', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [{ session_name: NAME, participants: [PLAYER], ...LINK_ONLY }],
          async (fixture, evidence) => {
            const { sessionId, as } = sessionReader(fixture, NAME);
            expect(
              await inviteDirectly(fixture, NAME, 'creator-only', ['outsider']),
            ).toMatchObject({ data: 1, error: null });
            const notices = await noticesOf(fixture, NAME, 'outsider');

            for (const target of ['outsider', 'confirmed-player'] as const) {
              expect(
                await invite(fixture, NAME, variant, [target]),
              ).toMatchObject({ success: false, error: { message } });
              expect(
                (await inviteDirectly(fixture, NAME, variant, [target])).error
                  ?.code,
              ).toBe('42501');
            }
            expect(await noticesOf(fixture, NAME, 'outsider')).toEqual(notices);
            expect(await noticesOf(fixture, NAME, 'confirmed-player')).toEqual(
              [],
            );

            const candidates = await as(variant, () =>
              getInviteCandidatesAction(sessionId),
            );
            expect(candidates).toMatchObject({
              success: false,
              error: { message: expect.stringContaining(message) },
            });
            const { data } = await fixture.actors[variant].client.rpc(
              'get_session_invited_user_ids',
              { p_session_id: sessionId },
            );
            expect(data ?? []).toEqual([]);
            for (const target of [INVITE, CANDIDATES, INVITE_RPC, INVITED_RPC])
              completeIntegrationCheck(evidence, target, 'authorization');
            completeIntegrationCheck(evidence, INVITE_RPC, 'rls');
          },
        );
      },
    );
});
