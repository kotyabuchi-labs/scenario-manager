import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { updateSessionRecapAction } from '../actions';
import { getSessionRecap } from '../adapter';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { createIntegrationAdminClient } from '@/__tests__/helpers/integrationFixture';
import { sessionReader } from '@/__tests__/helpers/sessionDetailIntegration';
import {
  KEEPER,
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';
import { ok } from '@/types/result';

const SAVE = 'action:src/app/(main)/sessions/history/[id]/actions.ts';
const TARGETS = {
  save: `${SAVE}#updateSessionRecapAction`,
  read: 'rpc:get_session_recap',
} as const;
const NAME = '卓';
const INSUFFICIENT_PRIVILEGE = '42501';
const CHECK_VIOLATION = '23514';
const COLUMNS = { recap_result: '全員生還', recap_body: '次は続編で。' };
const RECAP = { result: COLUMNS.recap_result, body: COLUMNS.recap_body };
const CHANGED = {
  result: '結'.repeat(30),
  body: `${'振'.repeat(1998)}\n返`,
};
const completed = {
  session_name: NAME,
  session_phase: 'COMPLETED',
  participants: [KEEPER, PLAYER, participant('outsider', 'PLAYER', 'PENDING')],
} as const;

/** 主催者が書いた状態にする */
const writeRecap = async (sessionId: string) => {
  const { error } = await createIntegrationAdminClient()
    .from('game_sessions')
    .update(COLUMNS)
    .eq('game_session_id', sessionId);
  expect(error).toBeNull();
};

describe.sequential('終わったセッションの振り返り', () => {
  for (const { variant, canRead } of [
    { variant: 'anonymous', canRead: false },
    { variant: 'creator-only', canRead: true },
    { variant: 'keeper-only', canRead: true },
    { variant: 'confirmed-player', canRead: true },
    { variant: 'outsider', canRead: false },
  ] as const)
    test(
      `結果と振り返りは、主催者と参加が確定した人にだけ返る（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-recap-read', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [completed],
          async (fixture, evidence) => {
            const { sessionId, as } = sessionReader(fixture, NAME);
            const { client } = fixture.actors[variant];
            await writeRecap(sessionId);
            const readAs = () => as(variant, () => getSessionRecap(sessionId));
            if (variant === 'anonymous') {
              const direct = await client.rpc('get_session_recap', {
                p_session_id: sessionId,
              });
              expect(direct.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
            } else expect(await readAs()).toEqual(ok(canRead ? RECAP : null));

            // 列は、主催者でも直接は読めない。絞り込みに使って値を推測することもできない。
            for (const column of ['recap_result', 'recap_body'] as const) {
              const selected = await client
                .from('game_sessions')
                .select(column)
                .eq('game_session_id', sessionId);
              expect(selected.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
              const filtered = await client
                .from('game_sessions')
                .select('game_session_id')
                .eq(column, COLUMNS[column]);
              expect(filtered.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
            }

            // 申請中・辞退では読めず、観戦でも参加が確定すれば読める
            if (variant === 'outsider')
              for (const [participant_status, expected] of [
                ['WITHDRAWN', null],
                ['CONFIRMED', RECAP],
              ] as const) {
                const changed = await createIntegrationAdminClient()
                  .from('session_participants')
                  .update({ participant_type: 'SPECTATOR', participant_status })
                  .eq('session_id', sessionId)
                  .eq('user_id', fixture.actors.outsider.identity.appUserId);
                expect(changed.error).toBeNull();
                expect(await readAs(), participant_status).toEqual(
                  ok(expected),
                );
              }
            completeIntegrationCheck(evidence, TARGETS.read, 'authorization');
            completeIntegrationCheck(evidence, TARGETS.read, 'response');
          },
        );
      },
    );

  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者は、完了したセッションの結果と振り返りを直すことも空にすることもできる（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-recap-save', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [completed],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            await writeRecap(sessionId);
            const initial = await read();
            for (const [recap, recap_result, recap_body] of [
              [CHANGED, CHANGED.result, CHANGED.body],
              [{ ...CHANGED, result: ' ' }, null, CHANGED.body],
              [{ result: '', body: '' }, null, null],
            ] as const) {
              vi.mocked(revalidatePath).mockClear();
              expect(
                await as(variant, () =>
                  updateSessionRecapAction(sessionId, recap),
                ),
              ).toEqual(ok(undefined));
              expect(await read()).toEqual({
                ...initial,
                session: {
                  ...initial.session,
                  recap_result,
                  recap_body,
                  updated_at: expect.any(String),
                },
              });
              expect(vi.mocked(revalidatePath).mock.calls).toEqual([
                [`/sessions/history/${sessionId}`],
              ]);
              expect(
                await as('confirmed-player', () => getSessionRecap(sessionId)),
              ).toEqual(
                ok({ result: recap_result ?? '', body: recap_body ?? '' }),
              );
            }
            completeIntegrationCheck(evidence, TARGETS.save, 'persist');
            completeIntegrationCheck(evidence, TARGETS.save, 'authorization');
          },
        );
      },
    );

  for (const { variant, message } of [
    { variant: 'anonymous', message: 'ログインが必要です' },
    { variant: 'outsider', message: 'この操作を行う権限がありません' },
    { variant: 'confirmed-player', message: 'この操作を行う権限がありません' },
  ] as const)
    test(
      `主催者でない人の結果と振り返りの保存を拒否し、何も変えない（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-recap-denied', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [completed],
          async (fixture, evidence) => {
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            await writeRecap(sessionId);
            const initial = await read();
            expect(
              await as(variant, () =>
                updateSessionRecapAction(sessionId, CHANGED),
              ),
            ).toEqual({
              success: false,
              error: expect.objectContaining({ message }),
            });
            // Action を通さない書き込みも、行に届かない
            await fixture.actors[variant].client
              .from('game_sessions')
              .update({ recap_result: '書き換え', recap_body: '書き換え' })
              .eq('game_session_id', sessionId);
            expect(await read()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, TARGETS.save, 'authorization');
          },
        );
      },
    );

  test(
    '完了していないセッションと、上限を超えた文は受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'session-recap-invalid',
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
        'CANCELLED',
        'COMPLETED',
      ] as const;
      await withSessions(
        context,
        'creator-only',
        phases.map((session_phase) => ({
          ...completed,
          session_name: session_phase,
          session_phase,
        })),
        async (fixture, evidence) => {
          const { client } = fixture.actors['creator-only'];
          for (const phase of phases) {
            const { sessionId, read, as } = sessionReader(fixture, phase);
            const initial = await read();
            const attempts =
              phase === 'COMPLETED'
                ? [
                    {
                      recap: { ...RECAP, result: '結'.repeat(31) },
                      message: '結果は30文字以内で入力してください',
                    },
                    {
                      recap: { ...RECAP, body: '振'.repeat(2001) },
                      message: '振り返りは2000文字以内で入力してください',
                    },
                  ]
                : [
                    {
                      recap: RECAP,
                      message: '今の状態ではこの操作はできません',
                    },
                  ];
            for (const { recap, message } of attempts) {
              expect(
                await as('creator-only', () =>
                  updateSessionRecapAction(sessionId, recap),
                ),
                phase,
              ).toEqual({ success: false, error: { message } });
              // Action を通さない書き込みも、DB が断る
              const direct = await client
                .from('game_sessions')
                .update({ recap_result: recap.result, recap_body: recap.body })
                .eq('game_session_id', sessionId);
              expect(direct.error?.code, phase).toBe(CHECK_VIOLATION);
              expect(await read(), phase).toEqual(initial);
            }
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGETS.save, 'validation');
        },
      );
    },
  );
});
