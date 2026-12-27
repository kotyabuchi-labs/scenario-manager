import { describe, expect, test } from 'vitest';

import {
  applyToSessionAction,
  removeParticipantAction,
  updateBasicInfoAction,
  updateMemoAction,
  withdrawFromSessionAction,
} from '../actions';
import { approveApplicationAction } from '../applications/actions';
import { confirmScheduleTimeBlocksAction } from '../schedule/confirm/actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  scheduleRpcArguments,
} from '@/__tests__/helpers/integrationFixture';
import {
  basicInfoOf,
  noticesOf,
  PARTICIPATION_ACTIONS,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import {
  jstToUtc,
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';
import type { RelatedSessionSeed } from '../../../../../../e2e/fixtures/scenarioSearch';

const RPC = 'rpc:remove_session_participant';
const ACTION = PARTICIPATION_ACTIONS.remove;
const RECRUITING = '募集中の卓';
const PREPARATION = '準備中の卓';
const INSUFFICIENT_PRIVILEGE = '42501';
const DENIED = {
  success: false,
  error: { message: 'この操作を行う権限がありません' },
};
const DATE = {
  startAt: jstToUtc('2099-01-10', '20:00'),
  endAt: jstToUtc('2099-01-10', '23:00'),
};

type Person = Exclude<Actor, 'anonymous'>;

const idOf = (fixture: ScenarioSearchIntegrationFixture, actor: Person) =>
  fixture.actors[actor].identity.appUserId;

/** 参加者を外す Action を actor の画面から呼ぶ。 */
const removeAs = (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
  actor: Person,
  target: Person,
) => {
  const { sessionId, as } = sessionReader(fixture, name);
  return as(actor, () =>
    removeParticipantAction(sessionId, idOf(fixture, target), { message: '' }),
  );
};

/** GM・作成者・プレイヤーと、申請中の outsider がいる募集中のセッションと、日程を決める前のセッション。 */
const sessionsOf = (
  confirmed: RelatedSessionSeed['participants'],
): RelatedSessionSeed[] => [
  {
    session_name: RECRUITING,
    links: ['配布資料'],
    participants: [...confirmed, participant('outsider', 'PLAYER', 'PENDING')],
  },
  {
    session_name: PREPARATION,
    session_phase: 'PREPARATION',
    participants: confirmed,
  },
];

/** 主催者の操作を、画面の Action から順に行い、それぞれの結果を返す。 */
const manageAs = async (
  fixture: ScenarioSearchIntegrationFixture,
  actor: Person,
  target: Person,
) => {
  const recruiting = sessionReader(fixture, RECRUITING);
  const preparation = sessionReader(fixture, PREPARATION);
  const { session } = await recruiting.read();
  return {
    edit: await recruiting.as(actor, () =>
      updateBasicInfoAction(recruiting.sessionId, session.updated_at, {
        ...basicInfoOf(session),
        sessionDescription: `${actor}が編集`,
      }),
    ),
    memo: await recruiting.as(actor, () =>
      updateMemoAction(recruiting.sessionId, `${actor}のメモ`),
    ),
    approve: await recruiting.as(actor, () =>
      approveApplicationAction(
        recruiting.sessionId,
        idOf(fixture, 'outsider'),
        'PLAYER',
      ),
    ),
    remove: await removeAs(fixture, RECRUITING, actor, target),
    confirm: await preparation.as(actor, () =>
      confirmScheduleTimeBlocksAction(preparation.sessionId, {
        timeBlocks: [DATE],
        lastSavedAt: null,
      }),
    ),
  };
};

describe.sequential('セッションの主催者', () => {
  test(
    'GM が作成者を外すと、作成者は主催者でなくなり、主催者あての通知も届かず、主催者の操作と値の読み出しが DB の直接の呼び出しでも拒否される',
    {
      meta: {
        ledger: {
          caseId: 'session-remove-creator',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const confirmed = [KEEPER, participant('creator-only'), PLAYER];
      await withSessions(
        context,
        'keeper-only',
        [
          ...sessionsOf(confirmed),
          {
            session_name: '申請が届く卓',
            participants: [
              ...confirmed,
              participant('outsider', 'PLAYER', 'WITHDRAWN'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { actors } = fixture;
          const creatorId = idOf(fixture, 'creator-only');
          const keeperId = idOf(fixture, 'keeper-only');
          for (const name of [RECRUITING, PREPARATION, '申請が届く卓']) {
            const { read } = sessionReader(fixture, name);
            expect((await read()).session.manager_ids, name).toEqual([
              keeperId,
              creatorId,
            ]);
            expect(
              await removeAs(fixture, name, 'keeper-only', 'creator-only'),
            ).toEqual({ success: true, data: undefined });

            const removed = await read();
            expect(removed.session, name).toMatchObject({
              created_by_id: creatorId,
              keeper_id: keeperId,
              manager_ids: [keeperId],
            });
            expect(
              removed.participants.find(({ user_id }) => user_id === creatorId)
                ?.participant_status,
            ).toBe('WITHDRAWN');
          }

          // 外されたあとの申請は、GM にだけ知らせる
          const received = sessionReader(fixture, '申請が届く卓');
          expect(
            await received.as('outsider', () =>
              applyToSessionAction(received.sessionId, {
                participantType: 'PLAYER',
              }),
            ),
          ).toMatchObject({ success: true });
          const typesOf = async (actor: Person) =>
            (await noticesOf(fixture, '申請が届く卓', actor)).map(
              ({ type }) => type,
            );
          expect(await typesOf('creator-only')).toEqual([
            'PARTICIPANT_REMOVED',
          ]);
          expect(await typesOf('keeper-only')).toEqual([
            'APPLICATION_RECEIVED',
          ]);

          const recruiting = sessionReader(fixture, RECRUITING);
          const preparation = sessionReader(fixture, PREPARATION);
          expect(
            await recruiting.as('keeper-only', () =>
              updateMemoAction(recruiting.sessionId, '黒幕は村長'),
            ),
          ).toMatchObject({ success: true });
          const initial = await Promise.all([
            recruiting.read(),
            preparation.read(),
          ]);
          expect(
            await manageAs(fixture, 'creator-only', 'confirmed-player'),
          ).toEqual({
            edit: DENIED,
            memo: DENIED,
            approve: DENIED,
            remove: DENIED,
            confirm: DENIED,
          });

          // 画面を通さずに、本人の JWT で DB を直接呼ぶ
          const { client } = actors['creator-only'];
          const { sessionId } = recruiting;
          const edited = await client
            .from('game_sessions')
            .update({ session_description: '書き換え' })
            .eq('game_session_id', sessionId)
            .select('game_session_id');
          expect(edited.data).toEqual([]);
          await client
            .from('session_participants')
            .update({ participant_status: 'CONFIRMED' })
            .match({
              session_id: sessionId,
              user_id: idOf(fixture, 'outsider'),
            });
          expect(
            (
              await client.rpc('remove_session_participant', {
                p_session_id: sessionId,
                p_user_id: idOf(fixture, 'confirmed-player'),
                p_message: '',
              })
            ).error?.code,
          ).toBe(INSUFFICIENT_PRIVILEGE);
          expect(
            (
              await client.rpc(
                'replace_confirmed_schedule_time_blocks',
                scheduleRpcArguments(preparation.sessionId, creatorId, [DATE]),
              )
            ).error?.message,
          ).toMatch(/not authorized/i);
          expect(
            await Promise.all([recruiting.read(), preparation.read()]),
          ).toEqual(initial);

          // GMメモ・リンク・申請中の参加は返らない。GM には返る
          const readAs = async (actor: 'creator-only' | 'keeper-only') => {
            const db = actors[actor].client;
            const [notes, links, pending] = await Promise.all([
              db.rpc('get_session_manager_notes', { p_session_id: sessionId }),
              db
                .from('session_links')
                .select('label')
                .eq('session_id', sessionId),
              db
                .from('session_participants')
                .select('user_id')
                .eq('session_id', sessionId)
                .eq('participant_status', 'PENDING'),
            ]);
            return [
              notes.data?.map(({ session_memo }) => session_memo),
              links.data,
              pending.data,
            ];
          };
          expect(await readAs('creator-only')).toEqual([[], [], []]);
          expect(await readAs('keeper-only')).toEqual([
            ['黒幕は村長'],
            [{ label: '配布資料' }],
            [{ user_id: idOf(fixture, 'outsider') }],
          ]);
          for (const aspect of ['persist', 'authorization'] as const) {
            completeIntegrationCheck(evidence, ACTION, aspect);
            completeIntegrationCheck(evidence, RPC, aspect);
          }
        },
      );
    },
  );

  test(
    'GM に外された作成者は、GM が1人もいなくなるか、参加が再び確定すると、主催者に戻る',
    {
      meta: {
        ledger: {
          caseId: 'session-removed-creator-returns',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const [NO_KEEPER, CONFIRMED] = ['GMが辞退する卓', '参加し直す卓'];
      await withSessions(
        context,
        'keeper-only',
        [NO_KEEPER, CONFIRMED].map((session_name) => ({
          session_name,
          participants: [KEEPER, participant('creator-only'), PLAYER],
        })),
        async (fixture, evidence) => {
          const creatorId = idOf(fixture, 'creator-only');
          const keeperId = idOf(fixture, 'keeper-only');
          const managersOf = async (name: string) =>
            (await sessionReader(fixture, name).read()).session.manager_ids;
          for (const name of [NO_KEEPER, CONFIRMED]) {
            expect(
              await removeAs(fixture, name, 'keeper-only', 'creator-only'),
            ).toMatchObject({ success: true });
            expect(await managersOf(name), name).toEqual([keeperId]);
          }

          const vacated = sessionReader(fixture, NO_KEEPER);
          expect(
            await vacated.as('keeper-only', () =>
              withdrawFromSessionAction(vacated.sessionId, {
                reason: '予定が合わなくなりました',
              }),
            ),
          ).toMatchObject({ success: true });
          expect(await managersOf(NO_KEEPER)).toEqual([creatorId]);
          // 抜けた GM の知らせは、主催者に戻った作成者に届く
          expect(
            (await noticesOf(fixture, NO_KEEPER, 'creator-only'))
              .map(({ type }) => type)
              .sort(),
          ).toEqual(['PARTICIPANT_REMOVED', 'PARTICIPANT_WITHDRAWN']);

          const rejoined = sessionReader(fixture, CONFIRMED);
          expect(
            await rejoined.as('creator-only', () =>
              applyToSessionAction(rejoined.sessionId, {
                participantType: 'PLAYER',
              }),
            ),
          ).toMatchObject({ success: true });
          // 申請しただけでは戻らない
          expect(await managersOf(CONFIRMED)).toEqual([keeperId]);
          expect(
            await rejoined.as('keeper-only', () =>
              approveApplicationAction(rejoined.sessionId, creatorId, 'PLAYER'),
            ),
          ).toMatchObject({ success: true });
          expect(await managersOf(CONFIRMED)).toEqual([keeperId, creatorId]);

          for (const name of [NO_KEEPER, CONFIRMED])
            expect(
              await removeAs(fixture, name, 'creator-only', 'confirmed-player'),
              name,
            ).toMatchObject({ success: true });
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '2人目の GM も、最初の GM と同じく主催者の操作ができ、GMメモを読める',
    {
      meta: {
        ledger: {
          caseId: 'session-co-keeper-manages',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const confirmed = [
        participant('confirmed-player', 'KEEPER'),
        KEEPER,
        participant('creator-only'),
      ];
      await withSessions(
        context,
        'keeper-only',
        [
          ...sessionsOf(confirmed),
          {
            session_name: '申請が届く卓',
            participants: [
              ...confirmed,
              participant('outsider', 'PLAYER', 'WITHDRAWN'),
            ],
          },
          {
            session_name: '作成者も申請する卓',
            participants: [
              participant('confirmed-player', 'KEEPER'),
              KEEPER,
              participant('creator-only', 'PLAYER', 'WITHDRAWN'),
            ],
          },
        ],
        async (fixture, evidence) => {
          // 申請は、作成者と GM の全員に1件ずつ知らせる
          const received = sessionReader(fixture, '申請が届く卓');
          expect(
            await received.as('outsider', () =>
              applyToSessionAction(received.sessionId, {
                participantType: 'PLAYER',
              }),
            ),
          ).toMatchObject({ success: true });
          for (const actor of [
            'creator-only',
            'keeper-only',
            'confirmed-player',
          ] as const)
            expect(
              await noticesOf(fixture, '申請が届く卓', actor),
              actor,
            ).toEqual([
              expect.objectContaining({ type: 'APPLICATION_RECEIVED' }),
            ]);

          // 作成者が自分で申請して自分で承認すると、GM には申請を知らせ、作成者には何も知らせない
          const own = sessionReader(fixture, '作成者も申請する卓');
          expect(
            await own.as('creator-only', () =>
              applyToSessionAction(own.sessionId, {
                participantType: 'PLAYER',
              }),
            ),
          ).toMatchObject({ success: true });
          expect(
            await own.as('creator-only', () =>
              approveApplicationAction(
                own.sessionId,
                idOf(fixture, 'creator-only'),
                'PLAYER',
              ),
            ),
          ).toMatchObject({ success: true });
          for (const actor of ['keeper-only', 'confirmed-player'] as const)
            expect(
              await noticesOf(fixture, '作成者も申請する卓', actor),
              actor,
            ).toEqual([
              expect.objectContaining({ type: 'APPLICATION_RECEIVED' }),
            ]);
          expect(
            await noticesOf(fixture, '作成者も申請する卓', 'creator-only'),
          ).toEqual([]);

          const recruiting = sessionReader(fixture, RECRUITING);
          expect((await recruiting.read()).session.keeper_id).toBe(
            idOf(fixture, 'confirmed-player'),
          );
          // 前の GM も外せる
          expect(
            await manageAs(fixture, 'keeper-only', 'confirmed-player'),
          ).toEqual({
            edit: expect.objectContaining({ success: true }),
            memo: expect.objectContaining({ success: true }),
            approve: expect.objectContaining({ success: true }),
            remove: expect.objectContaining({ success: true }),
            confirm: expect.objectContaining({ success: true }),
          });

          const { session, participants } = await recruiting.read();
          expect(session).toMatchObject({
            session_description: 'keeper-onlyが編集',
            session_memo: 'keeper-onlyのメモ',
          });
          const statusOf = (actor: Person) =>
            participants.find(({ user_id }) => user_id === idOf(fixture, actor))
              ?.participant_status;
          expect(statusOf('outsider')).toBe('CONFIRMED');
          expect(statusOf('confirmed-player')).toBe('WITHDRAWN');
          expect(
            (await sessionReader(fixture, PREPARATION).read()).session
              .schedule_phase,
          ).toBe('CONFIRMED');
          expect(
            (
              await fixture.actors['keeper-only'].client.rpc(
                'get_session_manager_notes',
                { p_session_id: recruiting.sessionId },
              )
            ).data,
          ).toEqual([
            expect.objectContaining({ session_memo: 'keeper-onlyのメモ' }),
          ]);
          completeIntegrationCheck(evidence, ACTION, 'authorization');
          completeIntegrationCheck(evidence, RPC, 'authorization');
        },
      );
    },
  );

  test(
    'GM が辞退するか外されると、残っている GM のうち最も早く確定した人が GM になる',
    {
      meta: {
        ledger: {
          caseId: 'session-next-keeper',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const [REMOVED, WITHDRAWN] = ['GMを外す卓', 'GMが辞退する卓'];
      await withSessions(
        context,
        'creator-only',
        [REMOVED, WITHDRAWN].map((session_name) => ({
          session_name,
          participants: [
            KEEPER,
            participant('confirmed-player', 'KEEPER'),
            participant('outsider', 'KEEPER'),
          ],
        })),
        async (fixture, evidence) => {
          // 利用者 ID の順では先に来る人を、あとに確定した人にする
          const [later, earlier] = (
            ['confirmed-player', 'outsider'] as const
          ).toSorted((a, b) => (idOf(fixture, a) < idOf(fixture, b) ? -1 : 1));
          if (later === undefined || earlier === undefined)
            throw new Error('GM の候補がいません。');
          const admin = createIntegrationAdminClient();
          for (const name of [REMOVED, WITHDRAWN])
            for (const [actor, approved_at] of [
              [earlier, '2026-12-01T00:00:00Z'],
              [later, '2026-12-02T00:00:00Z'],
            ] as const) {
              const { error } = await admin
                .from('session_participants')
                .update({ approved_at })
                .match({
                  session_id: sessionReader(fixture, name).sessionId,
                  user_id: idOf(fixture, actor),
                });
              expect(error).toBeNull();
            }

          expect(
            await removeAs(fixture, REMOVED, 'creator-only', 'keeper-only'),
          ).toMatchObject({ success: true });
          const withdrawn = sessionReader(fixture, WITHDRAWN);
          expect(
            await withdrawn.as('keeper-only', () =>
              withdrawFromSessionAction(withdrawn.sessionId, {
                reason: '予定が合わなくなりました',
              }),
            ),
          ).toMatchObject({ success: true });
          for (const name of [REMOVED, WITHDRAWN])
            expect(
              (await sessionReader(fixture, name).read()).session,
              name,
            ).toMatchObject({
              keeper_id: idOf(fixture, earlier),
              manager_ids: [
                idOf(fixture, earlier),
                idOf(fixture, later),
                idOf(fixture, 'creator-only'),
              ],
            });
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '参加している作成者が自分で辞退しても、主催者の操作を続けられる',
    {
      meta: {
        ledger: {
          caseId: 'session-creator-withdraw',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        sessionsOf([KEEPER, participant('creator-only'), PLAYER]),
        async (fixture, evidence) => {
          for (const name of [RECRUITING, PREPARATION]) {
            const { sessionId, read, as } = sessionReader(fixture, name);
            const { manager_ids } = (await read()).session;
            expect(
              await as('creator-only', () =>
                withdrawFromSessionAction(sessionId, {
                  reason: '予定が合わなくなりました',
                }),
              ),
            ).toMatchObject({ success: true });
            expect((await read()).session.manager_ids).toEqual(manager_ids);
          }
          expect(
            await manageAs(fixture, 'creator-only', 'confirmed-player'),
          ).toEqual({
            edit: expect.objectContaining({ success: true }),
            memo: expect.objectContaining({ success: true }),
            approve: expect.objectContaining({ success: true }),
            remove: expect.objectContaining({ success: true }),
            confirm: expect.objectContaining({ success: true }),
          });
          completeIntegrationCheck(evidence, ACTION, 'authorization');
          completeIntegrationCheck(evidence, RPC, 'authorization');
        },
      );
    },
  );

  test(
    'GM と作成者が同時に互いを外すと、先に外した1人だけが成功し、主催者が残る',
    {
      meta: {
        ledger: {
          caseId: 'session-remove-each-other',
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
            session_name: RECRUITING,
            participants: [KEEPER, participant('creator-only')],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read } = sessionReader(fixture, RECRUITING);
          const pairs = [
            ['creator-only', 'keeper-only'],
            ['keeper-only', 'creator-only'],
          ] as const;
          const results = await Promise.all(
            pairs.map(([actor, target]) =>
              fixture.actors[actor].client.rpc('remove_session_participant', {
                p_session_id: sessionId,
                p_user_id: idOf(fixture, target),
                p_message: '',
              }),
            ),
          );
          const winner = results.findIndex(({ data }) => data === true);
          expect(results.map(({ error }) => error?.code ?? null)).toEqual(
            pairs.map((_, index) =>
              index === winner ? null : INSUFFICIENT_PRIVILEGE,
            ),
          );
          const { session, participants } = await read();
          expect(session.manager_ids).toEqual(
            pairs[winner]?.slice(0, 1).map((actor) => idOf(fixture, actor)),
          );
          expect(
            participants.filter(
              ({ participant_status }) => participant_status === 'CONFIRMED',
            ),
          ).toHaveLength(1);
          completeIntegrationCheck(evidence, RPC, 'authorization');
        },
      );
    },
  );
});
