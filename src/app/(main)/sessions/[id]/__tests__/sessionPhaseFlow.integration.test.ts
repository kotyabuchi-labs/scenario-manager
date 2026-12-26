import { describe, expect, test } from 'vitest';

import { completeSessionAction, updateSessionPhaseAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { runScheduledFunction } from '@/__tests__/helpers/integrationFixture';
import {
  DETAIL_ACTIONS,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import { withSessions } from '@/__tests__/helpers/sessionsIntegration';

const HALF_HOUR = 30 * 60_000;

/** 今から数えて何枠目かで決めた開始時刻（30分刻み。0 は始まったばかり）から30分ずつの、確定した日程。 */
const confirmedAt = (...slots: readonly [number, ...number[]]) => {
  const current = Math.floor(Date.now() / HALF_HOUR);
  const timeOf = (slot: number) =>
    new Date((current + slot) * HALF_HOUR).toISOString();
  return {
    schedule_phase: 'CONFIRMED',
    schedule_date: timeOf(slots[0]),
    scheduleBlocks: slots.map((slot) => ({
      start_at: timeOf(slot),
      end_at: timeOf(slot + 1),
    })),
  } as const;
};

describe.sequential('セッションのフェーズの進み方', () => {
  test(
    '主催者の操作では、決まった順・募集の再開・中止にだけ変えられ、それ以外は受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'session-phase-transitions',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const phases = [
        'RECRUITING',
        'PREPARATION',
        'IN_PROGRESS',
        'COMPLETED',
        'CANCELLED',
      ] as const;
      const allowed = [
        { from: 'RECRUITING', to: 'PREPARATION' },
        { from: 'PREPARATION', to: 'RECRUITING' },
        { from: 'PREPARATION', to: 'IN_PROGRESS' },
        { from: 'IN_PROGRESS', to: 'COMPLETED' },
        { from: 'RECRUITING', to: 'CANCELLED' },
        { from: 'PREPARATION', to: 'CANCELLED' },
        { from: 'IN_PROGRESS', to: 'CANCELLED' },
      ] as const;
      const transitions = phases.flatMap((from) =>
        phases.map((to) => ({
          from,
          to,
          isAllowed: allowed.some(
            (item) => item.from === from && item.to === to,
          ),
        })),
      );
      await withSessions(
        context,
        'creator-only',
        transitions.map(({ from, to }) => ({
          session_name: `${from}から${to}`,
          session_phase: from,
          participants: [],
        })),
        async (fixture, evidence) => {
          for (const { from, to, isAllowed } of transitions) {
            const name = `${from}から${to}`;
            const { sessionId, read, as } = sessionReader(fixture, name);
            const before = await read();
            const result = await as('creator-only', () =>
              updateSessionPhaseAction(
                sessionId,
                to,
                before.session.updated_at,
              ),
            );
            if (isAllowed) {
              expect(result, name).toMatchObject({ success: true });
              expect((await read()).session.session_phase, name).toBe(to);
            } else {
              expect(result, name).toEqual({
                success: false,
                error: { message: '今の状態ではこの操作はできません' },
              });
              expect(await read(), name).toEqual(before);
            }
          }
          completeIntegrationCheck(evidence, DETAIL_ACTIONS.phase, 'persist');
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.phase,
            'validation',
          );
        },
      );
    },
  );

  test(
    '確定した日程のいちばん早い開始時刻を過ぎた募集中と準備中のセッションだけが進行中になり、主催者が完了にできる',
    {
      meta: {
        ledger: {
          caseId: 'session-phase-auto-start',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const started = [
        {
          session_name: '開始した募集中',
          session_phase: 'RECRUITING',
          ...confirmedAt(0),
        },
        {
          session_name: '2日程の1つ目が始まった準備中',
          session_phase: 'PREPARATION',
          ...confirmedAt(-1, 48),
        },
      ] as const;
      const kept = [
        {
          session_name: '開始前の募集中',
          session_phase: 'RECRUITING',
          ...confirmedAt(2),
        },
        {
          session_name: '開始前の準備中',
          session_phase: 'PREPARATION',
          ...confirmedAt(2, 48),
        },
        { session_name: '日程が未定の募集中', session_phase: 'RECRUITING' },
        { session_name: '日程が未定の準備中', session_phase: 'PREPARATION' },
        {
          session_name: '完了',
          session_phase: 'COMPLETED',
          ...confirmedAt(-1),
        },
        {
          session_name: '中止',
          session_phase: 'CANCELLED',
          ...confirmedAt(-1),
        },
      ] as const;
      await withSessions(
        context,
        'creator-only',
        [...started, ...kept].map((session) => ({
          ...session,
          participants: [],
        })),
        async (fixture, evidence) => {
          const before = await Promise.all(
            kept.map(({ session_name }) =>
              sessionReader(fixture, session_name).read(),
            ),
          );

          await runScheduledFunction('start_due_sessions');

          for (const [index, { session_name }] of kept.entries())
            expect(
              await sessionReader(fixture, session_name).read(),
              session_name,
            ).toEqual(before[index]);
          for (const { session_name } of started) {
            const { sessionId, read, as } = sessionReader(
              fixture,
              session_name,
            );
            const { session } = await read();
            expect(session.session_phase, session_name).toBe('IN_PROGRESS');
            expect(
              await as('creator-only', () =>
                completeSessionAction(sessionId, session.updated_at, {}),
              ),
            ).toMatchObject({ success: true });
            expect((await read()).session.session_phase).toBe('COMPLETED');
          }
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.complete,
            'persist',
          );
        },
      );
    },
  );
});
