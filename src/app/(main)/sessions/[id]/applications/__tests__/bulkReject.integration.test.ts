import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { rejectAllApplicationsAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  PARTICIPATION_ACTIONS,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';
import {
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';
import { listNotifications } from '@/app/(main)/notifications/adapter';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const RPC = 'rpc:reject_pending_applications';
const NAME = '卓';
const REASON = '日程が合わないため、今回は見送らせてください';
const NO_PERMISSION = 'この操作を行う権限がありません';
const INSUFFICIENT_PRIVILEGE = '42501';
const PHASE_DENIED = 'PT409';
const CHECK_VIOLATION = '23514';
const APPLICANTS = ['outsider', 'confirmed-player'] as const;
const PENDING_PLAYERS = [
  participant('outsider', 'PLAYER', 'PENDING'),
  participant('confirmed-player', 'SPECTATOR', 'PENDING'),
];

type Applicant = (typeof APPLICANTS)[number];

/** 本人の画面と同じ読み出しで、このセッションの通知を読む。 */
const noticesOf = async (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
  actor: Applicant | 'creator-only' | 'keeper-only',
) => {
  const { sessionId, as } = sessionReader(fixture, name);
  const { client, identity } = fixture.actors[actor];
  const own = await client
    .from('notifications')
    .select('notification_id')
    .eq('session_id', sessionId);
  if (own.error) throw new Error('通知を読めませんでした。');
  const ids = own.data.map(({ notification_id }) => notification_id);
  const listed = await as(actor, () => listNotifications(identity.appUserId));
  if (!listed.success) throw listed.error;
  return listed.data.filter(({ notification_id }) =>
    ids.includes(notification_id),
  );
};

/** 画面を通さずに、本人の JWT で DB の関数を直接呼ぶ。 */
const callDirectly = (
  { actors }: ScenarioSearchIntegrationFixture,
  actor:
    | 'creator-only'
    | 'keeper-only'
    | 'outsider'
    | 'confirmed-player'
    | 'anonymous',
  sessionId: string,
  reason: string,
) =>
  actors[actor].client.rpc('reject_pending_applications', {
    p_session_id: sessionId,
    p_reason: reason,
  });

describe.sequential('承認待ちの申請の一括拒否の規則', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者は準備中・進行中の承認待ちをすべて拒否でき、断られた人それぞれに理由の付いた通知が1件できる（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-bulk-reject', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [
            {
              session_name: 'PREPARATION',
              session_phase: 'PREPARATION',
              // 断られたあとは、フォロワーでない人には読めない
              visibility: 'FOLLOWERS_ONLY',
              participants: [
                participant('keeper-only', 'KEEPER'),
                ...PENDING_PLAYERS,
              ],
            },
            {
              session_name: 'IN_PROGRESS',
              session_phase: 'IN_PROGRESS',
              participants: [
                participant('keeper-only', 'KEEPER'),
                participant('creator-only', 'PLAYER', 'WITHDRAWN'),
                participant('confirmed-player'),
                participant('outsider', 'PLAYER', 'PENDING'),
              ],
            },
            { session_name: 'ほかの卓', participants: PENDING_PLAYERS },
          ],
          async (fixture, evidence) => {
            const other = sessionReader(fixture, 'ほかの卓');
            const otherInitial = await other.read();
            for (const { name, reason, rejected } of [
              // 前後の空白は理由に含めない
              {
                name: 'PREPARATION',
                reason: ` ${REASON}\n`,
                rejected: APPLICANTS,
              },
              { name: 'IN_PROGRESS', reason: ' ', rejected: ['outsider'] },
            ] satisfies {
              name: string;
              reason: string;
              rejected: readonly Applicant[];
            }[]) {
              const { sessionId, read, as } = sessionReader(fixture, name);
              const initial = await read();
              const rejectedIds = rejected.map(
                (actor) => fixture.actors[actor].identity.appUserId,
              );
              vi.mocked(revalidatePath).mockClear();
              expect(
                await as(variant, () =>
                  rejectAllApplicationsAction(sessionId, { reason }),
                ),
              ).toEqual({ success: true, data: rejected.length });
              expect(vi.mocked(revalidatePath).mock.calls).toEqual([
                [`/sessions/${sessionId}/applications`],
                ...sessionRevalidationCalls(sessionId),
              ]);

              // 承認待ちだけが消え、確定した人・辞退の記録・席は変わらない。
              expect(await read()).toEqual({
                ...initial,
                participants: initial.participants.filter(
                  ({ user_id }) => !rejectedIds.includes(user_id),
                ),
              });
              for (const userId of rejectedIds)
                await fixture.journal.removed({
                  kind: 'session_participants',
                  sessionId,
                  userId,
                });

              for (const actor of rejected)
                expect(await noticesOf(fixture, name, actor)).toEqual([
                  expect.objectContaining({
                    type: 'APPLICATION_REJECTED',
                    is_read: false,
                    left_session_name: name,
                    rejection_reason: name === 'PREPARATION' ? REASON : null,
                  }),
                ]);
              for (const actor of ['creator-only', 'keeper-only'] as const)
                expect(await noticesOf(fixture, name, actor)).toEqual([]);
            }
            expect(
              await noticesOf(fixture, 'IN_PROGRESS', 'confirmed-player'),
            ).toEqual([]);
            expect(await other.read()).toEqual(otherInitial);

            // 承認待ちが残っていなければ、成功と知らせない。
            const { sessionId, as } = sessionReader(fixture, 'PREPARATION');
            expect(
              await as(variant, () =>
                rejectAllApplicationsAction(sessionId, { reason: '' }),
              ),
            ).toEqual({
              success: false,
              error: {
                message:
                  '承認待ちの申請はもうありません。画面を読み込み直して確かめてください',
              },
            });
            const again = await callDirectly(fixture, variant, sessionId, '');
            expect(again).toMatchObject({ data: 0, error: null });
            for (const actor of APPLICANTS)
              expect(
                await noticesOf(fixture, 'PREPARATION', actor),
              ).toHaveLength(1);
            completeIntegrationCheck(
              evidence,
              PARTICIPATION_ACTIONS.rejectAll,
              'persist',
            );
            completeIntegrationCheck(evidence, RPC, 'persist');
            completeIntegrationCheck(
              evidence,
              PARTICIPATION_ACTIONS.rejectAll,
              'authorization',
            );
            completeIntegrationCheck(evidence, RPC, 'authorization');
          },
        );
      },
    );

  test(
    '募集中・完了・中止のセッションでは受け付けず、申請は残り、通知もできない',
    {
      meta: {
        ledger: {
          caseId: 'session-bulk-reject-phase-denied',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const phases = ['RECRUITING', 'COMPLETED', 'CANCELLED'] as const;
      await withSessions(
        context,
        'creator-only',
        phases.map((session_phase) => ({
          session_name: session_phase,
          session_phase,
          participants: PENDING_PLAYERS,
        })),
        async (fixture, evidence) => {
          for (const phase of phases) {
            const { sessionId, read, as } = sessionReader(fixture, phase);
            const initial = await read();
            expect(
              await as('creator-only', () =>
                rejectAllApplicationsAction(sessionId, { reason: REASON }),
              ),
              phase,
            ).toEqual({
              success: false,
              error: { message: '今の状態ではこの操作はできません' },
            });
            expect(
              (await callDirectly(fixture, 'creator-only', sessionId, REASON))
                .error?.code,
              phase,
            ).toBe(PHASE_DENIED);
            expect(await read()).toEqual(initial);
            for (const actor of APPLICANTS)
              expect(await noticesOf(fixture, phase, actor)).toEqual([]);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.rejectAll,
            'validation',
          );
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );

  test(
    '200文字の理由は受け付け、201文字は受け付けない。通知を作れなければ拒否も起きない',
    {
      meta: {
        ledger: {
          caseId: 'session-bulk-reject-reason',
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
            session_phase: 'PREPARATION',
            participants: PENDING_PLAYERS,
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const initial = await read();
          const tooLong = '理'.repeat(201);
          expect(
            await as('creator-only', () =>
              rejectAllApplicationsAction(sessionId, { reason: tooLong }),
            ),
          ).toEqual({
            success: false,
            error: { message: '拒否の理由は200文字以内で入力してください' },
          });
          expect(await read()).toEqual(initial);

          // 画面を通さなくても、通知の行に入らない理由なら、先に消した申請も元に戻る。
          expect(
            (await callDirectly(fixture, 'creator-only', sessionId, tooLong))
              .error?.code,
          ).toBe(CHECK_VIOLATION);
          expect(await read()).toEqual(initial);
          for (const actor of APPLICANTS)
            expect(await noticesOf(fixture, NAME, actor)).toEqual([]);
          expect(revalidatePath).not.toHaveBeenCalled();

          expect(
            await as('creator-only', () =>
              rejectAllApplicationsAction(sessionId, {
                reason: tooLong.slice(1),
              }),
            ),
          ).toEqual({ success: true, data: 2 });
          for (const { user_id: userId } of initial.participants)
            await fixture.journal.removed({
              kind: 'session_participants',
              sessionId,
              userId,
            });
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.rejectAll,
            'validation',
          );
          completeIntegrationCheck(evidence, RPC, 'validation');
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
      );
    },
  );

  for (const { variant, actor, message } of [
    { variant: 'anonymous', actor: 'anonymous', message: 'ログインが必要です' },
    { variant: 'outsider', actor: 'outsider', message: NO_PERMISSION },
    { variant: 'applicant', actor: 'confirmed-player', message: NO_PERMISSION },
  ] as const)
    test(
      `主催者でない人はまとめて拒否できず、申請は残る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-bulk-reject-denied',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          actor,
          [
            {
              session_name: NAME,
              session_phase: 'PREPARATION',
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
                rejectAllApplicationsAction(sessionId, { reason: REASON }),
              ),
            ).toMatchObject({ success: false, error: { message } });
            expect(
              (await callDirectly(fixture, actor, sessionId, REASON)).error
                ?.code,
            ).toBe(INSUFFICIENT_PRIVILEGE);
            expect(await read()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(
              evidence,
              PARTICIPATION_ACTIONS.rejectAll,
              'authorization',
            );
            completeIntegrationCheck(evidence, RPC, 'authorization');
            completeIntegrationCheck(evidence, RPC, 'rls');
          },
        );
      },
    );
});
