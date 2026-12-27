import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import {
  applyToSessionAction,
  updateSessionPhaseAction,
  withdrawFromSessionAction,
} from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { createIntegrationAdminClient } from '@/__tests__/helpers/integrationFixture';
import {
  DETAIL_ACTIONS,
  PARTICIPATION_ACTIONS,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import {
  confirmedOn,
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';

const NAME = '卓';
const INSUFFICIENT_PRIVILEGE = '42501';
const UNIQUE_VIOLATION = '23505';
const PHASE_DENIED = 'PT409';
const APPLICATION = {
  participantType: 'PLAYER',
  applicationMessage: '参加したいです',
} as const;
const REASON = '都合が悪くなったため';

describe.sequential('参加の申請・辞退の規則', () => {
  test(
    '他人の名義の申請・他人の申請の取り消し・他人の辞退は、直接書き込んでも変わらない',
    {
      meta: {
        ledger: {
          caseId: 'session-participation-others-denied',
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
          {
            session_name: NAME,
            participants: [
              participant('keeper-only', 'SPECTATOR', 'PENDING'),
              PLAYER,
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read } = sessionReader(fixture, NAME);
          const { actors } = fixture;
          const { client } = actors.outsider;
          const initial = await read();

          const applied = await client.from('session_participants').insert({
            session_id: sessionId,
            user_id: actors['creator-only'].identity.appUserId,
            participant_type: 'PLAYER',
            participant_status: 'PENDING',
          });
          expect(applied.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          expect(await read()).toEqual(initial);

          // 書ける行が無い削除と更新は、エラーにならず0行になる。
          const cancelled = await client
            .from('session_participants')
            .delete()
            .eq('session_id', sessionId)
            .eq('user_id', actors['keeper-only'].identity.appUserId)
            .select('user_id');
          expect(cancelled).toMatchObject({ error: null, data: [] });
          expect(await read()).toEqual(initial);

          const withdrawn = await client
            .from('session_participants')
            .update({
              participant_status: 'WITHDRAWN',
              withdrawal_reason: REASON,
            })
            .eq('session_id', sessionId)
            .eq('user_id', actors['confirmed-player'].identity.appUserId)
            .select('user_id');
          expect(withdrawn).toMatchObject({ error: null, data: [] });
          expect(await read()).toEqual(initial);

          for (const target of ['apply', 'cancel', 'withdraw'] as const)
            completeIntegrationCheck(
              evidence,
              PARTICIPATION_ACTIONS[target],
              'authorization',
            );
        },
      );
    },
  );

  test(
    '募集中でないセッションには申請できない',
    {
      meta: {
        ledger: {
          caseId: 'session-apply-not-recruiting',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const phases = [
        'PREPARATION',
        'IN_PROGRESS',
        'COMPLETED',
        'CANCELLED',
      ] as const;
      await withSessions(
        context,
        'outsider',
        phases.map((session_phase) => ({
          session_name: session_phase,
          session_phase,
          participants: [
            PLAYER,
            participant('keeper-only', 'PLAYER', 'WITHDRAWN'),
          ],
        })),
        async (fixture, evidence) => {
          const { actors } = fixture;
          for (const phase of phases) {
            const { sessionId, read, as } = sessionReader(fixture, phase);
            const initial = await read();
            expect(
              await as('outsider', () =>
                applyToSessionAction(sessionId, APPLICATION),
              ),
            ).toEqual({
              success: false,
              error: { message: 'このセッションは募集を終了しています' },
            });
            expect(await read()).toEqual(initial);

            // Action を通さずに書いても、新しい申請も、辞退した人の申請し直しもできない。
            const applied = await actors.outsider.client
              .from('session_participants')
              .insert({
                session_id: sessionId,
                user_id: actors.outsider.identity.appUserId,
                participant_type: 'PLAYER',
                participant_status: 'PENDING',
              });
            expect(applied.error?.code, phase).toBe(INSUFFICIENT_PRIVILEGE);
            const reapplied = await actors['keeper-only'].client
              .from('session_participants')
              .update({ participant_status: 'PENDING' })
              .eq('session_id', sessionId)
              .eq('user_id', actors['keeper-only'].identity.appUserId);
            expect(reapplied.error?.code, phase).toBe(PHASE_DENIED);
            expect(await read()).toEqual(initial);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.apply,
            'validation',
          );
        },
      );
    },
  );

  test(
    '同じ人の参加は1件までで、辞退した人の申請は、同じ1件が申請中に戻る',
    {
      meta: {
        ledger: {
          caseId: 'session-apply-once',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const statuses = ['PENDING', 'CONFIRMED', 'WITHDRAWN'] as const;
      await withSessions(
        context,
        'confirmed-player',
        statuses.map((status) => ({
          session_name: status,
          participants: [participant('confirmed-player', 'PLAYER', status)],
        })),
        async (fixture, evidence) => {
          const { client, identity } = fixture.actors['confirmed-player'];
          for (const status of statuses) {
            const { sessionId, read, as } = sessionReader(fixture, status);
            const initial = await read();

            // Action を通さずに書いても、2件目は作れない。
            const duplicated = await client
              .from('session_participants')
              .insert({
                session_id: sessionId,
                user_id: identity.appUserId,
                participant_type: 'SPECTATOR',
                participant_status: 'PENDING',
              });
            expect(duplicated.error?.code).toBe(UNIQUE_VIOLATION);
            expect(await read()).toEqual(initial);

            const result = await as('confirmed-player', () =>
              applyToSessionAction(sessionId, APPLICATION),
            );
            if (status !== 'WITHDRAWN') {
              expect(result).toEqual({
                success: false,
                error: { message: 'すでに申請済みです' },
              });
              expect(await read()).toEqual(initial);
              continue;
            }
            expect(result).toMatchObject({ success: true });
            const { participants } = await read();
            expect(participants).toHaveLength(1);
            expect(participants[0]).toMatchObject({
              user_id: identity.appUserId,
              participant_type: 'PLAYER',
              participant_status: 'PENDING',
              application_message: APPLICATION.applicationMessage,
              withdrawal_reason: null,
            });
          }
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.apply,
            'persist',
          );
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.apply,
            'validation',
          );
        },
      );
    },
  );

  test(
    '募集を締め切っても、承認待ちの申請は申請中のまま残る',
    {
      meta: {
        ledger: {
          caseId: 'session-close-keeps-pending',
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
              PLAYER,
              participant('outsider', 'PLAYER', 'PENDING'),
              participant('keeper-only', 'SPECTATOR', 'PENDING'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const initial = await read();
          expect(
            await as('creator-only', () =>
              updateSessionPhaseAction(
                sessionId,
                'PREPARATION',
                initial.session.updated_at,
              ),
            ),
          ).toMatchObject({ success: true });
          const saved = await read();
          expect(saved.session.session_phase).toBe('PREPARATION');
          expect(saved.participants).toEqual(initial.participants);
          completeIntegrationCheck(evidence, DETAIL_ACTIONS.phase, 'persist');
        },
      );
    },
  );

  test(
    '募集を再開しても、参加者・承認待ちの申請・確定した日程・提出されたスケジュールは変わらない',
    {
      meta: {
        ledger: {
          caseId: 'session-reopen-keeps',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const schedule = confirmedOn('2030-05-01', '20:00', '23:00');
      await withSessions(
        context,
        'creator-only',
        [
          {
            session_name: NAME,
            session_phase: 'PREPARATION',
            ...schedule,
            participants: [
              KEEPER,
              PLAYER,
              participant('outsider', 'PLAYER', 'PENDING'),
            ],
            availability: [
              { user: 'confirmed-player', ...schedule.scheduleBlocks[0] },
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const admin = createIntegrationAdminClient();
          const readSchedules = async () => {
            const [confirmed, submitted] = await Promise.all([
              admin
                .from('game_schedule_time_blocks')
                .select('*')
                .eq('session_id', sessionId),
              admin
                .from('session_availability_time_blocks')
                .select('*')
                .eq('session_id', sessionId),
            ]);
            expect(confirmed.data).toHaveLength(1);
            expect(submitted.data).toHaveLength(1);
            return { confirmed: confirmed.data, submitted: submitted.data };
          };
          const initial = await read();
          const schedules = await readSchedules();

          expect(
            await as('creator-only', () =>
              updateSessionPhaseAction(
                sessionId,
                'RECRUITING',
                initial.session.updated_at,
              ),
            ),
          ).toMatchObject({ success: true });

          const saved = await read();
          expect(saved.session).toEqual({
            ...initial.session,
            session_phase: 'RECRUITING',
            updated_at: expect.any(String),
          });
          expect(saved.participants).toEqual(initial.participants);
          expect(await readSchedules()).toEqual(schedules);
          completeIntegrationCheck(evidence, DETAIL_ACTIONS.phase, 'persist');
        },
      );
    },
  );

  test(
    '申請中か確定の参加者は、完了・中止でなければどの状態のセッションでも辞退できる',
    {
      meta: {
        ledger: {
          caseId: 'session-withdraw-phase',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const phases = [
        { phase: 'RECRUITING', isEnded: false },
        { phase: 'PREPARATION', isEnded: false },
        { phase: 'IN_PROGRESS', isEnded: false },
        { phase: 'COMPLETED', isEnded: true },
        { phase: 'CANCELLED', isEnded: true },
      ] as const;
      const seeds = phases.flatMap(({ phase, isEnded }) =>
        (['PENDING', 'CONFIRMED'] as const).map((status) => ({
          name: `${phase}の${status}`,
          phase,
          status,
          isEnded,
        })),
      );
      await withSessions(
        context,
        'confirmed-player',
        seeds.map(({ name, phase, status }) => ({
          session_name: name,
          session_phase: phase,
          participants: [participant('confirmed-player', 'PLAYER', status)],
        })),
        async (fixture, evidence) => {
          const { client, identity } = fixture.actors['confirmed-player'];
          for (const { name, isEnded } of seeds) {
            const { sessionId, read, as } = sessionReader(fixture, name);
            const initial = await read();
            const result = await as('confirmed-player', () =>
              withdrawFromSessionAction(sessionId, { reason: REASON }),
            );
            const saved = await read();
            if (isEnded) {
              expect(result).toEqual({
                success: false,
                error: { message: 'このセッションからは辞退できません' },
              });
              expect(saved).toEqual(initial);

              // Action を通さずに書いても、辞退にはならない。
              const withdrawn = await client
                .from('session_participants')
                .update({ participant_status: 'WITHDRAWN' })
                .eq('session_id', sessionId)
                .eq('user_id', identity.appUserId);
              expect(withdrawn.error?.code, name).toBe(PHASE_DENIED);
              expect(await read()).toEqual(initial);
              continue;
            }
            expect(result).toMatchObject({ success: true });
            const [before] = initial.participants;
            if (isNil(before)) throw new Error('参加者を作っていません。');
            expect(saved.participants).toEqual([
              {
                ...before,
                participant_status: 'WITHDRAWN',
                withdrawal_reason: REASON,
                updated_at: expect.any(String),
              },
            ]);
          }
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.withdraw,
            'persist',
          );
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.withdraw,
            'validation',
          );
        },
      );
    },
  );
});
