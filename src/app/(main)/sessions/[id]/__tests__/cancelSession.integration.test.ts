import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { cancelSessionAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withApplicationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';

const TARGET =
  'action:src/app/(main)/sessions/[id]/actions.ts#cancelSessionAction';
const REASON = '止'.repeat(500);
const denied = [
  { variant: 'anonymous', message: 'ログインが必要です' },
  { variant: 'outsider', message: 'この操作を行う権限がありません' },
  { variant: 'confirmed-player', message: 'この操作を行う権限がありません' },
] as const;

describe.sequential('中止Actionの利用者JWT境界', () => {
  test(
    '作成者がセッションを中止し、中止の理由とともに新しいリクエストで再取得できる',
    {
      meta: {
        ledger: {
          caseId: 'session-cancel',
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
            () => cancelSessionAction(sessionId, { reason: REASON }),
          );
          expect(result.success).toBe(true);

          // 参加者の行は変えず、セッションだけが中止の状態になる
          const saved = await snapshot();
          expect(saved).toEqual({
            session: {
              ...initial.session,
              session_phase: 'CANCELLED',
              cancel_reason: REASON,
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
              () => cancelSessionAction(sessionId, { reason: REASON }, true),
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
      `${variant}の中止を拒否し、セッションと参加行を保持する`,
      {
        meta: {
          ledger: {
            caseId: 'session-cancel-deny',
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
              () => cancelSessionAction(session.sessionId, { reason: REASON }),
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

  test(
    '501文字の中止の理由を拒否し、セッションを保持する',
    {
      meta: {
        ledger: {
          caseId: 'session-cancel-invalid',
          variant: 'reason-too-long',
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
              cancelSessionAction(session.sessionId, {
                reason: `${REASON}止`,
              }),
          );
          expect(result).toMatchObject({
            success: false,
            error: { message: '取り消し理由は500文字以内で入力してください' },
          });
          expect(await snapshot()).toEqual(initial);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
      );
    },
  );
});
