import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { addParticipantAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  noticesOf,
  PARTICIPATION_ACTIONS,
  saveCapacity,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';
import {
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';
import type { Enums } from '@/db/types';

const RPC = 'rpc:add_session_participant';
const ACTION = PARTICIPATION_ACTIONS.add;
const NAME = '卓';
const NO_PERMISSION = 'この操作を行う権限がありません';
const NO_SEATS = '残りのプレイヤー募集席がありません';
const INSUFFICIENT_PRIVILEGE = '42501';
const PHASE_DENIED = 'PT409';

type Person = Exclude<Actor, 'anonymous'>;
type ParticipantType = Enums<'participant_type'>;

const idOf = ({ actors }: ScenarioSearchIntegrationFixture, person: Person) =>
  actors[person].identity.appUserId;

/** 画面を通さずに、本人の JWT で DB の関数を直接呼ぶ。 */
const callDirectly = (
  fixture: ScenarioSearchIntegrationFixture,
  actor: Actor,
  sessionId: string,
  target: Person,
  type: ParticipantType = 'PLAYER',
) =>
  fixture.actors[actor].client.rpc('add_session_participant', {
    p_session_id: sessionId,
    p_user_id: idOf(fixture, target),
    p_participant_type: type,
  });

/** 新しくできる参加の行を後始末の対象にしてから、選んだ全員を同時に加える。 */
const addAll = async (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
  actor: Actor,
  targets: readonly Person[],
  participantType: ParticipantType,
) => {
  const { sessionId, as } = sessionReader(fixture, name);
  const resources = targets.map(
    (target) =>
      ({
        kind: 'session_participants',
        sessionId,
        userId: idOf(fixture, target),
      }) as const,
  );
  for (const resource of resources) await fixture.journal.reserve(resource);
  const added = await as(actor, () =>
    Promise.all(
      resources.map(async (resource) => ({
        resource,
        result: await addParticipantAction(sessionId, {
          userId: resource.userId,
          participantType,
        }),
      })),
    ),
  );
  for (const { resource, result } of added)
    if (result.success) await fixture.journal.record(resource);
  return added.map(({ result }) => result);
};

describe.sequential('参加者を直接加える規則', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者が加えた利用者は申請中を経ずに確定になり、席が減り、本人に通知が1件できる（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-add-participant',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [
            {
              session_name: 'PLAYER',
              session_phase: 'PREPARATION',
              participants: [KEEPER, PLAYER],
            },
            {
              session_name: 'SPECTATOR',
              session_phase: 'IN_PROGRESS',
              participants: [KEEPER, PLAYER],
            },
          ],
          async (fixture, evidence) => {
            const userId = idOf(fixture, 'outsider');
            for (const { type, seats } of [
              { type: 'PLAYER', seats: 1 },
              { type: 'SPECTATOR', seats: 0 },
            ] as const) {
              const { sessionId, read, as } = sessionReader(fixture, type);
              const initial = await read();
              vi.mocked(revalidatePath).mockClear();
              expect(
                await addAll(fixture, type, variant, ['outsider'], type),
              ).toEqual([{ success: true, data: undefined }]);
              expect(vi.mocked(revalidatePath).mock.calls).toEqual(
                sessionRevalidationCalls(sessionId),
              );

              const added = await read();
              const { session, participants } = added;
              expect(session).toEqual({
                ...initial.session,
                remaining_seat_count:
                  initial.session.remaining_seat_count - seats,
                updated_at: expect.any(String),
              });
              expect(
                participants.filter(({ user_id }) => user_id !== userId),
              ).toEqual(initial.participants);
              expect(
                participants.filter(({ user_id }) => user_id === userId),
              ).toEqual([
                expect.objectContaining({
                  participant_type: type,
                  participant_status: 'CONFIRMED',
                  approved_at: expect.any(String),
                }),
              ]);
              // 応答が届かずに送り直したときは、済んだことを成功として返し、何も変えない
              expect(
                await as(variant, () =>
                  addParticipantAction(
                    sessionId,
                    { userId, participantType: type },
                    true,
                  ),
                ),
              ).toEqual({ success: true, data: undefined });
              expect(await read()).toEqual(added);
              expect(await noticesOf(fixture, type, 'outsider')).toEqual([
                expect.objectContaining({ type: 'PARTICIPANT_ADDED' }),
              ]);
              for (const actor of [
                'creator-only',
                'keeper-only',
                'confirmed-player',
              ] as const)
                expect(await noticesOf(fixture, type, actor)).toEqual([]);
            }
            for (const aspect of ['persist', 'authorization'] as const) {
              completeIntegrationCheck(evidence, ACTION, aspect);
              completeIntegrationCheck(evidence, RPC, aspect);
            }
          },
        );
      },
    );

  test(
    '辞退した利用者を加えると、参加は増えず、前の参加が選んだ枠の確定に戻る',
    {
      meta: {
        ledger: {
          caseId: 'session-add-withdrawn',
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
            session_name: NAME,
            participants: [
              KEEPER,
              participant('confirmed-player', 'SPECTATOR', 'WITHDRAWN'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const userId = idOf(fixture, 'confirmed-player');
          // 辞退したときの理由が、加え直したあとの参加に残らない。
          await fixture.actors['confirmed-player'].client
            .from('session_participants')
            .update({ withdrawal_reason: '都合がつかなくなりました' })
            .match({ session_id: sessionId, user_id: userId });
          const initial = await read();
          expect(
            await as('creator-only', () =>
              addParticipantAction(sessionId, {
                userId,
                participantType: 'PLAYER',
              }),
            ),
          ).toMatchObject({ success: true });
          expect(await read()).toEqual({
            ...initial,
            session: {
              ...initial.session,
              remaining_seat_count: initial.session.remaining_seat_count - 1,
              updated_at: expect.any(String),
            },
            participants: initial.participants.map((row) =>
              row.user_id === userId
                ? {
                    ...row,
                    participant_type: 'PLAYER',
                    participant_status: 'CONFIRMED',
                    approved_at: expect.any(String),
                    withdrawal_reason: null,
                  }
                : row,
            ),
          });
          expect(await noticesOf(fixture, NAME, 'confirmed-player')).toEqual([
            expect.objectContaining({ type: 'PARTICIPANT_ADDED' }),
          ]);
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '確定した参加者と申請中の利用者は加えられず、枠と状態は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'session-add-existing',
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
            session_name: NAME,
            participants: [
              KEEPER,
              PLAYER,
              participant('outsider', 'PLAYER', 'PENDING'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const initial = await read();
          for (const target of ['confirmed-player', 'outsider'] as const) {
            expect(
              await as('creator-only', () =>
                addParticipantAction(sessionId, {
                  userId: idOf(fixture, target),
                  participantType: 'SPECTATOR',
                }),
              ),
              target,
            ).toEqual({
              success: false,
              error: {
                message:
                  'この利用者はすでに参加しているか、参加を申請しています。画面を読み込み直して確かめてください',
              },
            });
            expect(
              await callDirectly(
                fixture,
                'creator-only',
                sessionId,
                target,
                'SPECTATOR',
              ),
            ).toMatchObject({ data: 'ALREADY_PARTICIPANT', error: null });
            expect(await noticesOf(fixture, NAME, target)).toEqual([]);
          }
          expect(await read()).toEqual(initial);
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );

  test(
    '残りの席を超えてプレイヤーを加えられず、同時に加えても1人だけになる',
    {
      meta: {
        ledger: {
          caseId: 'session-add-seats',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [{ session_name: NAME, participants: [KEEPER] }],
        async (fixture, evidence) => {
          await saveCapacity(fixture, NAME, 1);
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const targets = ['confirmed-player', 'outsider'] as const;
          const results = await addAll(
            fixture,
            NAME,
            'creator-only',
            targets,
            'PLAYER',
          );
          expect(results).toContainEqual({ success: true, data: undefined });
          expect(results).toContainEqual({
            success: false,
            error: { message: NO_SEATS },
          });
          const full = await read();
          expect(full.session.remaining_seat_count).toBe(0);
          expect(full.participants).toHaveLength(2);

          const rejected = targets[results.findIndex((r) => !r.success)];
          if (rejected === undefined)
            throw new Error('加えられなかった利用者がいません。');
          expect(
            (await callDirectly(fixture, 'creator-only', sessionId, rejected))
              .error?.message,
          ).toBe(NO_SEATS);
          expect(await read()).toEqual(full);
          expect(await noticesOf(fixture, NAME, rejected)).toEqual([]);

          // 観戦者は席を使わないので、満席でも加えられる。
          const userId = idOf(fixture, rejected);
          expect(
            await as('creator-only', () =>
              addParticipantAction(sessionId, {
                userId,
                participantType: 'SPECTATOR',
              }),
            ),
          ).toMatchObject({ success: true });
          await fixture.journal.record({
            kind: 'session_participants',
            sessionId,
            userId,
          });
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
      );
    },
  );

  test(
    'GM のいないセッションに GM として加えた利用者は GM になり、主催者の操作ができる',
    {
      meta: {
        ledger: {
          caseId: 'session-add-keeper',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [{ session_name: NAME, keeper: null, participants: [PLAYER] }],
        async (fixture, evidence) => {
          const { read } = sessionReader(fixture, NAME);
          expect(
            await addAll(
              fixture,
              NAME,
              'creator-only',
              ['keeper-only'],
              'KEEPER',
            ),
          ).toMatchObject([{ success: true }]);
          const { session } = await read();
          expect(session.keeper_id).toBe(idOf(fixture, 'keeper-only'));
          expect(
            await addAll(fixture, NAME, 'keeper-only', ['outsider'], 'PLAYER'),
          ).toMatchObject([{ success: true }]);
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    'GM のいるセッションには GM として加えられず、GM は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'session-add-keeper-taken',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [{ session_name: NAME, participants: [KEEPER, PLAYER] }],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const initial = await read();
          expect(
            await as('creator-only', () =>
              addParticipantAction(sessionId, {
                userId: idOf(fixture, 'outsider'),
                participantType: 'KEEPER',
              }),
            ),
          ).toEqual({
            success: false,
            error: {
              message:
                'GM はもう決まっています。画面を読み込み直して確かめてください',
            },
          });
          expect(
            await callDirectly(
              fixture,
              'creator-only',
              sessionId,
              'outsider',
              'KEEPER',
            ),
          ).toMatchObject({ data: 'KEEPER_TAKEN', error: null });
          expect(await read()).toEqual(initial);
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );

  test(
    '完了・中止のセッションには参加者を加えられず、参加者は増えない',
    {
      meta: {
        ledger: {
          caseId: 'session-add-ended',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const phases = ['COMPLETED', 'CANCELLED'] as const;
      await withSessions(
        context,
        'creator-only',
        phases.map((session_phase) => ({
          session_name: session_phase,
          session_phase,
          participants: [KEEPER],
        })),
        async (fixture, evidence) => {
          for (const phase of phases) {
            const { sessionId, read, as } = sessionReader(fixture, phase);
            const initial = await read();
            expect(
              await as('creator-only', () =>
                addParticipantAction(sessionId, {
                  userId: idOf(fixture, 'outsider'),
                  participantType: 'PLAYER',
                }),
              ),
              phase,
            ).toEqual({
              success: false,
              error: { message: '今の状態ではこの操作はできません' },
            });
            expect(
              (
                await callDirectly(
                  fixture,
                  'creator-only',
                  sessionId,
                  'outsider',
                )
              ).error?.code,
              phase,
            ).toBe(PHASE_DENIED);
            expect(await read()).toEqual(initial);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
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
      `主催者でない人は参加者を加えられず、自分も加えられない（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-add-denied', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [{ session_name: NAME, participants: [PLAYER] }],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            const initial = await read();
            for (const target of ['keeper-only', 'outsider'] as const) {
              expect(
                await as(variant, () =>
                  addParticipantAction(sessionId, {
                    userId: idOf(fixture, target),
                    participantType: 'PLAYER',
                  }),
                ),
              ).toMatchObject({ success: false, error: { message } });
              expect(
                (await callDirectly(fixture, variant, sessionId, target)).error
                  ?.code,
              ).toBe(INSUFFICIENT_PRIVILEGE);
            }
            expect(await read()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, ACTION, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'rls');
          },
        );
      },
    );
});
