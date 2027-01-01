import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { updateSessionPhaseAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withApplicationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';

const TARGET =
  'action:src/app/(main)/sessions/[id]/actions.ts#updateSessionPhaseAction';
const STALE_UPDATED_AT = '2000-01-01T00:00:00+00:00';
const denied = [
  { variant: 'anonymous', message: 'ログインが必要です' },
  { variant: 'outsider', message: 'この操作を行う権限がありません' },
  { variant: 'confirmed-player', message: 'この操作を行う権限がありません' },
] as const;

describe.sequential('状態の変更Actionの利用者JWT境界', () => {
  test(
    '作成者が募集中のセッションを準備中に変え、新しいリクエストで再取得できる',
    {
      meta: {
        ledger: {
          caseId: 'session-phase-update',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withApplicationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async ({ actors, session, journal, initial, snapshot }, evidence) => {
          const { sessionId } = session;
          const result = await withIntegrationRequest(
            actors['creator-only'],
            journal.ownerTag,
            () =>
              updateSessionPhaseAction(
                sessionId,
                'PREPARATION',
                initial.session.updated_at,
              ),
          );
          expect(result.success).toBe(true);

          // 参加者の行は変えず、セッションの状態だけが変わる
          const saved = await snapshot();
          expect(saved).toEqual({
            session: {
              ...initial.session,
              session_phase: 'PREPARATION',
              updated_at: expect.any(String),
            },
            participants: initial.participants,
          });
          expect(vi.mocked(revalidatePath).mock.calls).toEqual(
            sessionRevalidationCalls(sessionId),
          );
          // 応答が届かずに送り直したときは、済んだことを成功として返し、何も変えない
          expect(
            await withIntegrationRequest(
              actors['creator-only'],
              journal.ownerTag,
              () =>
                updateSessionPhaseAction(
                  sessionId,
                  'PREPARATION',
                  initial.session.updated_at,
                  true,
                ),
            ),
          ).toMatchObject({ success: true });
          expect(await snapshot()).toEqual(saved);
          completeIntegrationCheck(evidence, TARGET, 'persist');
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
      );
    },
  );

  for (const { variant, message } of denied) {
    test(
      `${variant}の状態の変更を拒否し、セッションと参加行を保持する`,
      {
        meta: {
          ledger: {
            caseId: 'session-phase-update-deny',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withApplicationIntegrationFixture(
          context,
          [{ role: 'operator', actor: variant }],
          async ({ actors, session, journal, initial, snapshot }, evidence) => {
            const result = await withIntegrationRequest(
              actors[variant],
              journal.ownerTag,
              () =>
                updateSessionPhaseAction(
                  session.sessionId,
                  'PREPARATION',
                  initial.session.updated_at,
                ),
            );
            expect(result).toMatchObject({
              success: false,
              error: { message },
            });
            expect(await snapshot()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, TARGET, 'authorization');
          },
        );
      },
    );
  }

  const invalid = [
    {
      variant: 'forbidden-transition',
      title: '募集中から完了への遷移',
      phase: 'COMPLETED',
      stale: false,
      message: '今の状態ではこの操作はできません',
    },
    {
      variant: 'stale-updated-at',
      title: '古い更新日時での変更',
      phase: 'PREPARATION',
      stale: true,
      message:
        'ほかの画面でセッションが更新されました。ページを再読み込みしてから、もう一度お試しください',
    },
  ] as const;

  for (const { variant, title, phase, stale, message } of invalid) {
    test(
      `${title}を拒否し、セッションを保持する`,
      {
        meta: {
          ledger: {
            caseId: 'session-phase-update-invalid',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withApplicationIntegrationFixture(
          context,
          [{ role: 'operator', actor: 'creator-only' }],
          async ({ actors, session, journal, initial, snapshot }, evidence) => {
            const result = await withIntegrationRequest(
              actors['creator-only'],
              journal.ownerTag,
              () =>
                updateSessionPhaseAction(
                  session.sessionId,
                  phase,
                  stale ? STALE_UPDATED_AT : initial.session.updated_at,
                ),
            );
            expect(result).toMatchObject({
              success: false,
              error: { message },
            });
            expect(await snapshot()).toEqual(initial);
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, TARGET, 'validation');
          },
        );
      },
    );
  }
});
