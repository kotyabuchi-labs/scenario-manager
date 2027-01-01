import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { applyToSessionAction, removeParticipantAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  noticesOf,
  PARTICIPATION_ACTIONS,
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

const RPC = 'rpc:remove_session_participant';
const ACTION = PARTICIPATION_ACTIONS.remove;
const NAME = '卓';
const MESSAGE = '連絡が取れないため、今回は席を空けさせてください';
const NO_PERMISSION = 'この操作を行う権限がありません';
const INSUFFICIENT_PRIVILEGE = '42501';
const PHASE_DENIED = 'PT409';
const CHECK_VIOLATION = '23514';

type Person = Exclude<Actor, 'anonymous'>;

/** 画面を通さずに、本人の JWT で DB の関数を直接呼ぶ。 */
const callDirectly = (
  { actors }: ScenarioSearchIntegrationFixture,
  actor: Actor,
  sessionId: string,
  target: Person,
  message = '',
) =>
  actors[actor].client.rpc('remove_session_participant', {
    p_session_id: sessionId,
    p_user_id: actors[target].identity.appUserId,
    p_message: message,
  });

describe.sequential('参加者を外す規則', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者が外した参加者は辞退済みになり、席が戻り、本人にだけメッセージの付いた通知が1件できる（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-remove-participant',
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
              session_name: 'RECRUITING',
              // 外されたあとは、フォロワーでない人には読めない
              visibility: 'FOLLOWERS_ONLY',
              participants: [KEEPER, PLAYER, participant('outsider')],
            },
            {
              session_name: 'IN_PROGRESS',
              session_phase: 'IN_PROGRESS',
              participants: [
                KEEPER,
                participant('confirmed-player', 'SPECTATOR'),
                participant('outsider'),
              ],
            },
          ],
          async (fixture, evidence) => {
            const targetId =
              fixture.actors['confirmed-player'].identity.appUserId;
            for (const { name, message, saved, seats } of [
              // 前後の空白はメッセージに含めない
              {
                name: 'RECRUITING',
                message: ` ${MESSAGE}\n`,
                saved: MESSAGE,
                seats: 1,
              },
              { name: 'IN_PROGRESS', message: ' ', saved: null, seats: 0 },
            ]) {
              const { sessionId, read, as } = sessionReader(fixture, name);
              const initial = await read();
              vi.mocked(revalidatePath).mockClear();
              expect(
                await as(variant, () =>
                  removeParticipantAction(sessionId, targetId, { message }),
                ),
              ).toEqual({ success: true, data: undefined });
              expect(vi.mocked(revalidatePath).mock.calls).toEqual(
                sessionRevalidationCalls(sessionId),
              );

              const removed = await read();
              expect(removed).toEqual({
                ...initial,
                session: {
                  ...initial.session,
                  remaining_seat_count:
                    initial.session.remaining_seat_count + seats,
                  updated_at: expect.any(String),
                },
                participants: initial.participants.map((row) =>
                  row.user_id === targetId
                    ? { ...row, participant_status: 'WITHDRAWN' }
                    : row,
                ),
              });

              // もう一度外しても、成功と知らせず、通知も増えない。
              expect(
                await as(variant, () =>
                  removeParticipantAction(sessionId, targetId, { message }),
                ),
              ).toEqual({
                success: false,
                error: {
                  message:
                    'この利用者はもう参加していません。画面を読み込み直して確かめてください',
                },
              });
              // 応答が届かずに送り直したときは、済んだことを成功として返し、何も変えない
              expect(
                await as(variant, () =>
                  removeParticipantAction(
                    sessionId,
                    targetId,
                    { message },
                    true,
                  ),
                ),
              ).toEqual({ success: true, data: undefined });
              expect(
                await callDirectly(
                  fixture,
                  variant,
                  sessionId,
                  'confirmed-player',
                ),
              ).toMatchObject({ data: false, error: null });
              expect(await read()).toEqual(removed);
              expect(
                await noticesOf(fixture, name, 'confirmed-player'),
              ).toEqual([
                expect.objectContaining({
                  type: 'PARTICIPANT_REMOVED',
                  is_read: false,
                  left_session_name: name,
                  organizer_message: saved,
                }),
              ]);
              // 本人の辞退ではないので、主催者とほかの参加者には何も届かない。
              for (const actor of [
                'creator-only',
                'keeper-only',
                'outsider',
              ] as const)
                expect(await noticesOf(fixture, name, actor)).toEqual([]);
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
    '作成者が GM を外すと、GM が空になり、前の GM は主催者の操作ができなくなる',
    {
      meta: {
        ledger: {
          caseId: 'session-remove-keeper',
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
          const { actors } = fixture;
          const keeperId = actors['keeper-only'].identity.appUserId;
          const playerId = actors['confirmed-player'].identity.appUserId;
          expect((await read()).session.keeper_id).toBe(keeperId);
          expect(
            await as('creator-only', () =>
              removeParticipantAction(sessionId, keeperId, { message: '' }),
            ),
          ).toMatchObject({ success: true });

          const vacated = await read();
          expect(vacated.session.keeper_id).toBeNull();
          expect(
            await as('keeper-only', () =>
              removeParticipantAction(sessionId, playerId, { message: '' }),
            ),
          ).toEqual({ success: false, error: { message: NO_PERMISSION } });
          expect(
            (
              await callDirectly(
                fixture,
                'keeper-only',
                sessionId,
                'confirmed-player',
              )
            ).error?.code,
          ).toBe(INSUFFICIENT_PRIVILEGE);
          expect(await read()).toEqual(vacated);
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '完了・中止のセッションでは参加者を外せず、参加は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'session-remove-ended',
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
          participants: [KEEPER, PLAYER],
        })),
        async (fixture, evidence) => {
          const targetId =
            fixture.actors['confirmed-player'].identity.appUserId;
          for (const phase of phases) {
            const { sessionId, read, as } = sessionReader(fixture, phase);
            const initial = await read();
            expect(
              await as('creator-only', () =>
                removeParticipantAction(sessionId, targetId, { message: '' }),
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
                  'confirmed-player',
                )
              ).error?.code,
              phase,
            ).toBe(PHASE_DENIED);
            expect(await read()).toEqual(initial);
            expect(await noticesOf(fixture, phase, 'confirmed-player')).toEqual(
              [],
            );
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );

  test(
    '外された人は、今も読めるセッションにだけ申請し直せる',
    {
      meta: {
        ledger: {
          caseId: 'session-remove-reapply',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        (['PUBLIC', 'FOLLOWERS_ONLY'] as const).map((visibility) => ({
          session_name: visibility,
          visibility,
          participants: [KEEPER, PLAYER],
        })),
        async (fixture, evidence) => {
          const { client, identity } = fixture.actors['confirmed-player'];
          const statusOf = async (name: string) =>
            (await sessionReader(fixture, name).read()).participants.find(
              ({ user_id }) => user_id === identity.appUserId,
            )?.participant_status;
          for (const { name, applied, status } of [
            { name: 'PUBLIC', applied: true, status: 'PENDING' },
            { name: 'FOLLOWERS_ONLY', applied: false, status: 'WITHDRAWN' },
          ]) {
            const { sessionId, as } = sessionReader(fixture, name);
            expect(
              await as('creator-only', () =>
                removeParticipantAction(sessionId, identity.appUserId, {
                  message: '',
                }),
              ),
            ).toMatchObject({ success: true });
            expect(
              await as('confirmed-player', () =>
                applyToSessionAction(sessionId, { participantType: 'PLAYER' }),
              ),
              name,
            ).toMatchObject({ success: applied });
            expect(await statusOf(name), name).toBe(status);
          }

          // 画面を通さずに自分の参加を申請中へ書き戻しても、読めないセッションには戻れない。
          const { sessionId } = sessionReader(fixture, 'FOLLOWERS_ONLY');
          await client
            .from('session_participants')
            .update({ participant_status: 'PENDING' })
            .eq('session_id', sessionId)
            .eq('user_id', identity.appUserId);
          expect(await statusOf('FOLLOWERS_ONLY')).toBe('WITHDRAWN');
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '200文字のメッセージは受け付け、201文字は受け付けない。通知を作れなければ参加も外れない',
    {
      meta: {
        ledger: {
          caseId: 'session-remove-message',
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
          const targetId =
            fixture.actors['confirmed-player'].identity.appUserId;
          const initial = await read();
          const tooLong = '伝'.repeat(201);
          expect(
            await as('creator-only', () =>
              removeParticipantAction(sessionId, targetId, {
                message: tooLong,
              }),
            ),
          ).toEqual({
            success: false,
            error: { message: 'メッセージは200文字以内で入力してください' },
          });
          // 画面を通さなくても、通知の行に入らない長さなら、先に外した参加も元に戻る。
          expect(
            (
              await callDirectly(
                fixture,
                'creator-only',
                sessionId,
                'confirmed-player',
                tooLong,
              )
            ).error?.code,
          ).toBe(CHECK_VIOLATION);
          expect(await read()).toEqual(initial);
          expect(await noticesOf(fixture, NAME, 'confirmed-player')).toEqual(
            [],
          );
          expect(revalidatePath).not.toHaveBeenCalled();

          expect(
            await as('creator-only', () =>
              removeParticipantAction(sessionId, targetId, {
                message: tooLong.slice(1),
              }),
            ),
          ).toMatchObject({ success: true });
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, RPC, 'validation');
          completeIntegrationCheck(evidence, RPC, 'atomicity');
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
      `主催者でない人は参加者を外せず、参加は確定のまま残る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-remove-denied',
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
              session_name: NAME,
              participants: [KEEPER, PLAYER],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            const initial = await read();
            expect(
              await as(variant, () =>
                removeParticipantAction(
                  sessionId,
                  fixture.actors['keeper-only'].identity.appUserId,
                  { message: '' },
                ),
              ),
            ).toMatchObject({ success: false, error: { message } });
            expect(
              (await callDirectly(fixture, variant, sessionId, 'keeper-only'))
                .error?.code,
            ).toBe(INSUFFICIENT_PRIVILEGE);
            expect(await read()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, ACTION, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'rls');
          },
        );
      },
    );

  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者は、自分を参加者から外せない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-remove-self-denied',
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
              session_name: NAME,
              participants: [KEEPER, participant('creator-only')],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            const initial = await read();
            expect(
              await as(variant, () =>
                removeParticipantAction(
                  sessionId,
                  fixture.actors[variant].identity.appUserId,
                  { message: '' },
                ),
              ),
            ).toEqual({ success: false, error: { message: NO_PERMISSION } });
            expect(
              (await callDirectly(fixture, variant, sessionId, variant)).error
                ?.code,
            ).toBe(INSUFFICIENT_PRIVILEGE);
            expect(await read()).toEqual(initial);
            expect(await noticesOf(fixture, NAME, variant)).toEqual([]);
            completeIntegrationCheck(evidence, ACTION, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'authorization');
          },
        );
      },
    );

  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者は、ほかの人の参加を表に直接書き込んで外したり加えたりできない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-participants-direct-write-denied',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        const organizer =
          variant === 'creator-only' ? 'keeper-only' : 'creator-only';
        await withSessions(
          context,
          variant,
          [
            {
              session_name: NAME,
              participants: [
                KEEPER,
                participant('creator-only'),
                PLAYER,
                participant('outsider', 'PLAYER', 'WITHDRAWN'),
              ],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read } = sessionReader(fixture, NAME);
            const { client } = fixture.actors[variant];
            const initial = await read();
            const rowOf = (target: Person) =>
              ({
                session_id: sessionId,
                user_id: fixture.actors[target].identity.appUserId,
              }) as const;
            for (const { target, values } of [
              {
                target: organizer,
                values: { participant_status: 'WITHDRAWN' },
              },
              {
                target: 'confirmed-player',
                values: { participant_status: 'WITHDRAWN' },
              },
              {
                target: 'confirmed-player',
                values: { participant_status: 'PENDING' },
              },
              {
                target: 'confirmed-player',
                values: { participant_type: 'SPECTATOR' },
              },
              // 申請中に戻してから承認する2段階の1段目と、直接の確定
              { target: 'outsider', values: { participant_status: 'PENDING' } },
              {
                target: 'outsider',
                values: { participant_status: 'CONFIRMED' },
              },
            ] as const) {
              const { error } = await client
                .from('session_participants')
                .update(values)
                .match(rowOf(target));
              expect(error?.code, `${target} ${JSON.stringify(values)}`).toBe(
                INSUFFICIENT_PRIVILEGE,
              );
            }
            // 削除は規則に合う行だけが対象になるので、エラーにはならず0件になる。
            for (const target of [
              organizer,
              'confirmed-player',
              'outsider',
            ] as const)
              expect(
                (
                  await client
                    .from('session_participants')
                    .delete()
                    .match(rowOf(target))
                ).error,
              ).toBeNull();
            expect(await read()).toEqual(initial);
            completeIntegrationCheck(evidence, RPC, 'rls');
          },
        );
      },
    );
});
