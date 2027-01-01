import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { withdrawFromSessionAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withApplicationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';

const TARGET =
  'action:src/app/(main)/sessions/[id]/actions.ts#withdrawFromSessionAction';
const REASON = '辞'.repeat(200);
const denied = [
  { variant: 'anonymous', message: 'ログインが必要です' },
  { variant: 'outsider', message: 'このセッションに参加していません' },
] as const;
const invalid = [
  {
    variant: 'empty-reason',
    reasons: ['', '   '],
    message: '辞退理由を入力してください',
  },
  {
    variant: 'reason-too-long',
    reasons: [`${REASON}辞`],
    message: '辞退理由は200文字以内で入力してください',
  },
] as const;

describe.sequential('辞退Actionの利用者JWT境界', () => {
  test(
    '承認済み参加者が本人の参加を辞退し、主催者の新しいリクエストで再取得できる',
    {
      meta: {
        ledger: {
          caseId: 'session-withdraw',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withApplicationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        async ({ actors, session, journal, initial, snapshot }, evidence) => {
          const { sessionId, playerId } = session;
          const result = await withIntegrationRequest(
            actors['confirmed-player'],
            journal.ownerTag,
            () => withdrawFromSessionAction(sessionId, { reason: REASON }),
          );
          expect(result.success).toBe(true);

          const saved = await snapshot();
          // 承認済みの PLAYER が抜けた分だけ、残りの席がトリガーで1つ戻る。
          expect(saved.session).toEqual({
            ...initial.session,
            remaining_seat_count: initial.session.remaining_seat_count + 1,
            updated_at: expect.any(String),
          });
          const confirmed = initial.participants.find(
            (row) => row.user_id === playerId,
          );
          expect(
            saved.participants.find((row) => row.user_id === playerId),
          ).toEqual({
            ...confirmed,
            participant_status: 'WITHDRAWN',
            withdrawal_reason: REASON,
            updated_at: expect.any(String),
          });
          expect(
            saved.participants.filter((row) => row.user_id !== playerId),
          ).toEqual(
            initial.participants.filter((row) => row.user_id !== playerId),
          );
          expect(vi.mocked(revalidatePath).mock.calls).toEqual(
            sessionRevalidationCalls(sessionId),
          );
          // 応答が届かずに送り直したときは、済んだことを成功として返し、何も変えない
          expect(
            await withIntegrationRequest(
              actors['confirmed-player'],
              journal.ownerTag,
              () =>
                withdrawFromSessionAction(sessionId, { reason: REASON }, true),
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
      `${variant}の辞退を拒否し、参加行と親状態を保持する`,
      {
        meta: {
          ledger: {
            caseId: 'session-withdraw-deny',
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
                withdrawFromSessionAction(session.sessionId, {
                  reason: REASON,
                }),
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

  for (const { variant, reasons, message } of invalid) {
    test(
      `${variant}の辞退理由を拒否し、参加を保持する`,
      {
        meta: {
          ledger: {
            caseId: 'session-withdraw-invalid',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withApplicationIntegrationFixture(
          context,
          [{ role: 'operator', actor: 'confirmed-player' }],
          async ({ actors, session, journal, initial, snapshot }, evidence) => {
            for (const reason of reasons) {
              const result = await withIntegrationRequest(
                actors['confirmed-player'],
                journal.ownerTag,
                () => withdrawFromSessionAction(session.sessionId, { reason }),
              );
              expect(result).toMatchObject({
                success: false,
                error: { message },
              });
              expect(await snapshot()).toEqual(initial);
            }
            expect(revalidatePath).not.toHaveBeenCalled();
            completeIntegrationCheck(evidence, TARGET, 'validation');
          },
        );
      },
    );
  }
});
