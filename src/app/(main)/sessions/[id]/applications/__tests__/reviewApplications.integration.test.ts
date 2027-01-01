import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { describe, expect, test, vi } from 'vitest';

import { applyToSessionAction } from '../../actions';
import { approveApplicationAction, rejectApplicationAction } from '../actions';
import { getApplications } from '../adapter';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  PARTICIPATION_ACTIONS,
  saveCapacity,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';
import {
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

const NAME = '卓';
const FOLLOWERS_ONLY = 'フォロワーのみの卓';
const MALFORMED_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAI';
const INSUFFICIENT_PRIVILEGE = '42501';
const PHASE_DENIED = 'PT409';
const RAISED = 'P0001';
const NO_PERMISSION = 'この操作を行う権限がありません';
const NO_SEATS = '残りのプレイヤー募集席がありません';
const APPLICATION = { participantType: 'PLAYER' } as const;
const PENDING_PLAYERS = [
  participant('outsider', 'PLAYER', 'PENDING'),
  participant('confirmed-player', 'PLAYER', 'PENDING'),
];

/** 参加者の行から、確定した人の ID だけを取り出す。 */
const confirmedIds = (
  rows: readonly { user_id: string; participant_status: string }[],
) =>
  rows
    .filter(({ participant_status }) => participant_status === 'CONFIRMED')
    .map(({ user_id }) => user_id);

describe.sequential('参加申請の承認・拒否の規則', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者は募集中・準備中・進行中の申請を承認・拒否でき、拒否した申請は残らない（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-review-phase', variant, binding: 'main' },
        },
      },
      async (context) => {
        const phases = ['RECRUITING', 'PREPARATION', 'IN_PROGRESS'] as const;
        await withSessions(
          context,
          variant,
          [
            ...phases.map((session_phase) => ({
              session_name: session_phase,
              session_phase,
              participants: [
                participant('keeper-only', 'KEEPER'),
                ...PENDING_PLAYERS,
              ],
            })),
            {
              session_name: FOLLOWERS_ONLY,
              visibility: 'FOLLOWERS_ONLY',
              participants: [
                participant('keeper-only', 'KEEPER'),
                ...PENDING_PLAYERS,
              ],
            },
          ],
          async (fixture, evidence) => {
            const { actors, journal } = fixture;
            const rejectedId = actors.outsider.identity.appUserId;
            const approvedId = actors['confirmed-player'].identity.appUserId;
            for (const phase of phases) {
              const { sessionId, read, as } = sessionReader(fixture, phase);
              const initial = await read();
              vi.mocked(revalidatePath).mockClear();
              expect(
                await as(variant, () =>
                  rejectApplicationAction(sessionId, rejectedId),
                ),
              ).toMatchObject({ success: true });
              expect(vi.mocked(revalidatePath).mock.calls).toEqual([
                [`/sessions/${sessionId}/applications`],
                ...sessionRevalidationCalls(sessionId),
              ]);
              // 拒否した申請だけが消え、席も、ほかの参加も変わらない。
              expect(await read()).toEqual({
                ...initial,
                participants: initial.participants.filter(
                  ({ user_id }) => user_id !== rejectedId,
                ),
              });
              // 応答が届かずに送り直したときは、済んだことを成功として返し、何も変えない
              const rejected = await read();
              expect(
                await as(variant, () =>
                  rejectApplicationAction(sessionId, rejectedId, true),
                ),
              ).toMatchObject({ success: true });
              expect(await read()).toEqual(rejected);
              const listed = await as(variant, () =>
                getApplications(sessionId),
              );
              if (!listed.success) throw listed.error;
              expect(listed.data.map(({ userId }) => userId)).not.toContain(
                rejectedId,
              );
              const own = await actors.outsider.client
                .from('session_participants')
                .select('user_id')
                .eq('session_id', sessionId)
                .eq('user_id', rejectedId);
              expect(own).toMatchObject({ error: null, data: [] });

              expect(
                await as(variant, () =>
                  approveApplicationAction(sessionId, approvedId, 'PLAYER'),
                ),
              ).toMatchObject({ success: true });
              expect(confirmedIds((await read()).participants)).toContain(
                approvedId,
              );

              // 募集中なら、拒否された人はもう一度申請できる。
              if (phase === 'RECRUITING') {
                expect(
                  await as('outsider', () =>
                    applyToSessionAction(sessionId, APPLICATION),
                  ),
                ).toMatchObject({ success: true });
                expect((await read()).participants).toContainEqual(
                  expect.objectContaining({
                    user_id: rejectedId,
                    participant_status: 'PENDING',
                  }),
                );
              } else {
                await journal.removed({
                  kind: 'session_participants',
                  sessionId,
                  userId: rejectedId,
                });
              }
            }

            // 拒否されて読めなくなったセッションには、募集中でも申請できない。
            const { sessionId, read, as } = sessionReader(
              fixture,
              FOLLOWERS_ONLY,
            );
            expect(
              await as(variant, () =>
                rejectApplicationAction(sessionId, rejectedId),
              ),
            ).toMatchObject({ success: true });
            await journal.removed({
              kind: 'session_participants',
              sessionId,
              userId: rejectedId,
            });
            const rejected = await read();
            expect(
              await as('outsider', () =>
                applyToSessionAction(sessionId, APPLICATION),
              ),
            ).toMatchObject({ success: false });
            const direct = await actors.outsider.client
              .from('session_participants')
              .insert({
                session_id: sessionId,
                user_id: rejectedId,
                participant_type: 'PLAYER',
                participant_status: 'PENDING',
              });
            expect(direct.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
            expect(await read()).toEqual(rejected);
            expect(
              await actors.outsider.client
                .from('game_sessions')
                .select('game_session_id')
                .eq('game_session_id', sessionId),
            ).toMatchObject({ data: [], error: null });

            for (const target of ['approve', 'reject'] as const) {
              completeIntegrationCheck(
                evidence,
                PARTICIPATION_ACTIONS[target],
                'persist',
              );
              completeIntegrationCheck(
                evidence,
                PARTICIPATION_ACTIONS[target],
                'authorization',
              );
            }
          },
        );
      },
    );

  test(
    '完了・中止のセッションの申請は、承認も拒否もできない',
    {
      meta: {
        ledger: {
          caseId: 'session-review-ended',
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
          participants: PENDING_PLAYERS,
        })),
        async (fixture, evidence) => {
          const applicantId = fixture.actors.outsider.identity.appUserId;
          for (const phase of phases) {
            const { sessionId, read, as } = sessionReader(fixture, phase);
            const initial = await read();
            for (const review of [
              () => approveApplicationAction(sessionId, applicantId, 'PLAYER'),
              () => rejectApplicationAction(sessionId, applicantId),
            ]) {
              expect(await as('creator-only', review)).toEqual({
                success: false,
                error: { message: '今の状態ではこの操作はできません' },
              });
              expect(await read()).toEqual(initial);
            }

            // Action を通さずに書いても、承認も拒否もできない。
            const { client } = fixture.actors['creator-only'];
            const approved = await client
              .from('session_participants')
              .update({ participant_status: 'CONFIRMED' })
              .eq('session_id', sessionId)
              .eq('user_id', applicantId);
            expect(approved.error?.code, phase).toBe(PHASE_DENIED);
            // 削除は規則に合う行だけが対象になるので、エラーにはならず0件になる。
            const rejected = await client
              .from('session_participants')
              .delete()
              .eq('session_id', sessionId)
              .eq('user_id', applicantId)
              .select('user_id');
            expect(rejected, phase).toMatchObject({ error: null, data: [] });
            expect(await read()).toEqual(initial);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          for (const target of ['approve', 'reject'] as const)
            completeIntegrationCheck(
              evidence,
              PARTICIPATION_ACTIONS[target],
              'validation',
            );
        },
      );
    },
  );

  for (const { variant, actor, message } of [
    {
      variant: 'anonymous',
      actor: 'anonymous',
      message: 'ログインが必要です',
    },
    { variant: 'outsider', actor: 'outsider', message: NO_PERMISSION },
    {
      variant: 'applicant',
      actor: 'confirmed-player',
      message: NO_PERMISSION,
    },
  ] as const)
    test(
      `主催者でない人は申請を拒否できず、申請は残る（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-reject-denied', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          actor,
          [
            {
              session_name: NAME,
              participants: [
                participant('confirmed-player', 'PLAYER', 'PENDING'),
              ],
            },
          ],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            const initial = await read();
            expect(
              await as(actor, () =>
                rejectApplicationAction(
                  sessionId,
                  fixture.actors['confirmed-player'].identity.appUserId,
                ),
              ),
            ).toMatchObject({ success: false, error: { message } });
            expect(await read()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(
              evidence,
              PARTICIPATION_ACTIONS.reject,
              'authorization',
            );
          },
        );
      },
    );

  test(
    '形の正しくない ID と、辞退した人の拒否は受け付けず、辞退の記録は残る',
    {
      meta: {
        ledger: {
          caseId: 'session-reject-invalid',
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
              ...PENDING_PLAYERS,
              participant('keeper-only', 'PLAYER', 'WITHDRAWN'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const initial = await read();
          const applicantId = fixture.actors.outsider.identity.appUserId;
          for (const { session, applicant, message } of [
            {
              session: MALFORMED_ID,
              applicant: applicantId,
              message: '無効なセッションIDです',
            },
            {
              session: sessionId,
              applicant: MALFORMED_ID,
              message: '無効な利用者IDです',
            },
            {
              session: sessionId,
              applicant: fixture.actors['keeper-only'].identity.appUserId,
              message: 'この申請は既に処理済みです',
            },
          ]) {
            expect(
              await as('creator-only', () =>
                rejectApplicationAction(session, applicant),
              ),
            ).toEqual({ success: false, error: { message } });
            expect(await read()).toEqual(initial);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.reject,
            'validation',
          );
        },
      );
    },
  );

  test(
    '申請者は、自分の参加を直接書き込んでも、確定にも別の枠にもできない',
    {
      meta: {
        ledger: {
          caseId: 'session-self-confirm-denied',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'outsider',
        [
          { session_name: NAME, participants: PENDING_PLAYERS },
          {
            session_name: '辞退した卓',
            participants: [participant('outsider', 'PLAYER', 'WITHDRAWN')],
          },
          { session_name: '申請していない卓', participants: [] },
        ],
        async (fixture, evidence) => {
          const { sessionId, read } = sessionReader(fixture, NAME);
          const { client, identity } = fixture.actors.outsider;
          const initial = await read();
          for (const change of [
            { participant_status: 'CONFIRMED' },
            { participant_type: 'KEEPER' },
          ] as const) {
            const updated = await client
              .from('session_participants')
              .update(change)
              .eq('session_id', sessionId)
              .eq('user_id', identity.appUserId);
            expect(updated.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          }
          expect(await read()).toEqual(initial);

          const withdrawn = sessionReader(fixture, '辞退した卓');
          const beforeReturn = await withdrawn.read();
          const returned = await client
            .from('session_participants')
            .update({ participant_status: 'CONFIRMED' })
            .eq('session_id', withdrawn.sessionId)
            .eq('user_id', identity.appUserId);
          expect(returned.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          expect(await withdrawn.read()).toEqual(beforeReturn);

          const unapplied = sessionReader(fixture, '申請していない卓');
          const inserted = await client.from('session_participants').insert({
            session_id: unapplied.sessionId,
            user_id: identity.appUserId,
            participant_type: 'PLAYER',
            participant_status: 'CONFIRMED',
          });
          expect(inserted.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          expect((await unapplied.read()).participants).toEqual([]);
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.approve,
            'authorization',
          );
        },
      );
    },
  );

  test(
    '画面で見ていた枠から変わった申請は承認できず、申請は残る',
    {
      meta: {
        ledger: {
          caseId: 'session-approve-role-changed',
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
            participants: [participant('outsider', 'KEEPER', 'PENDING')],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const applicantId = fixture.actors.outsider.identity.appUserId;
          const initial = await read();
          expect(
            await as('creator-only', () =>
              approveApplicationAction(sessionId, applicantId, 'PLAYER'),
            ),
          ).toEqual({
            success: false,
            error: {
              message:
                '申請の枠が変わっています。画面を読み込み直して確かめてください',
            },
          });
          expect(await read()).toEqual(initial);
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.approve,
            'validation',
          );
        },
      );
    },
  );

  test(
    'プレイヤーの確定は残りの席までで、同時に承認しても上限を超えない',
    {
      meta: {
        ledger: {
          caseId: 'session-review-seats',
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
            session_name: '画面で同時',
            participants: [
              ...PENDING_PLAYERS,
              participant('keeper-only', 'SPECTATOR', 'PENDING'),
            ],
          },
          { session_name: 'DB で同時', participants: PENDING_PLAYERS },
          {
            session_name: 'GM の枠',
            participants: [participant('outsider', 'KEEPER', 'PENDING')],
          },
        ],
        async (fixture, evidence) => {
          const { actors } = fixture;
          const applicantIds = [
            actors.outsider.identity.appUserId,
            actors['confirmed-player'].identity.appUserId,
          ];

          await saveCapacity(fixture, '画面で同時', 1);
          const { sessionId, read, as } = sessionReader(fixture, '画面で同時');
          const results = await as('creator-only', () =>
            Promise.all(
              applicantIds.map((id) =>
                approveApplicationAction(sessionId, id, 'PLAYER'),
              ),
            ),
          );
          expect(results.filter(({ success }) => success)).toHaveLength(1);
          const full = await read();
          const [winner] = confirmedIds(full.participants);
          const loser = applicantIds.find((id) => id !== winner);
          if (isNil(loser)) throw new Error('残りの申請がありません。');
          expect(confirmedIds(full.participants)).toHaveLength(1);
          expect(full.session.remaining_seat_count).toBe(0);

          // 満席になったあとの承認は、理由を示して断り、申請を残す。
          expect(
            await as('creator-only', () =>
              approveApplicationAction(sessionId, loser, 'PLAYER'),
            ),
          ).toEqual({ success: false, error: { message: NO_SEATS } });
          expect(await read()).toEqual(full);

          // 観戦者は席を使わないので、満席でも承認できる。
          const spectatorId = actors['keeper-only'].identity.appUserId;
          expect(
            await as('creator-only', () =>
              approveApplicationAction(sessionId, spectatorId, 'SPECTATOR'),
            ),
          ).toMatchObject({ success: true });
          const withSpectator = await read();
          expect(confirmedIds(withSpectator.participants)).toContain(
            spectatorId,
          );
          expect(withSpectator.session.remaining_seat_count).toBe(0);

          // GM の枠の承認でも、残りの席は減らない。
          const keeper = sessionReader(fixture, 'GM の枠');
          const beforeKeeper = await keeper.read();
          expect(
            await keeper.as('creator-only', () =>
              approveApplicationAction(
                keeper.sessionId,
                actors.outsider.identity.appUserId,
                'KEEPER',
              ),
            ),
          ).toMatchObject({ success: true });
          const afterKeeper = await keeper.read();
          expect(confirmedIds(afterKeeper.participants)).toEqual([
            actors.outsider.identity.appUserId,
          ]);
          expect(afterKeeper.session.remaining_seat_count).toBe(
            beforeKeeper.session.remaining_seat_count,
          );

          // Action の確認を通らない同時の更新も、DB が1人だけにする。
          await saveCapacity(fixture, 'DB で同時', 1);
          const direct = sessionReader(fixture, 'DB で同時');
          const updates = await Promise.all(
            applicantIds.map((id) =>
              actors['creator-only'].client
                .from('session_participants')
                .update({ participant_status: 'CONFIRMED' })
                .eq('session_id', direct.sessionId)
                .eq('user_id', id),
            ),
          );
          const codes = updates.flatMap(({ error }) =>
            isNil(error) ? [] : [error.code],
          );
          expect(codes).toEqual([RAISED]);
          expect(confirmedIds((await direct.read()).participants)).toHaveLength(
            1,
          );

          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.approve,
            'persist',
          );
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.approve,
            'validation',
          );
        },
      );
    },
  );

  test(
    '参加上限が無いセッションでは、確定した人数にかかわらずプレイヤーを承認できる',
    {
      meta: {
        ledger: {
          caseId: 'session-review-unlimited',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [{ session_name: NAME, participants: PENDING_PLAYERS }],
        async (fixture, evidence) => {
          const { actors } = fixture;
          await saveCapacity(fixture, NAME, 0);
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const applicantIds = [
            actors.outsider.identity.appUserId,
            actors['confirmed-player'].identity.appUserId,
          ];
          for (const id of applicantIds)
            expect(
              await as('creator-only', () =>
                approveApplicationAction(sessionId, id, 'PLAYER'),
              ),
            ).toMatchObject({ success: true });
          const saved = await read();
          expect(confirmedIds(saved.participants).toSorted()).toEqual(
            applicantIds.toSorted(),
          );
          expect(saved.session).toMatchObject({
            max_participant_count: 0,
            remaining_seat_count: 0,
          });
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.approve,
            'persist',
          );
        },
      );
    },
  );
});
