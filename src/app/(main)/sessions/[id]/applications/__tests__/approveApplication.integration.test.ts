import { revalidatePath } from 'next/cache';
import { describe, expect, test, vi } from 'vitest';

import { approveApplicationAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withApplicationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { sessionRevalidationCalls } from '@/__tests__/helpers/sessionRevalidation';

const TARGET =
  'action:src/app/(main)/sessions/[id]/applications/actions.ts#approveApplicationAction';
const NO_PERMISSION = 'この操作を行う権限がありません';
const denied = [
  { variant: 'anonymous', message: 'ログインが必要です' },
  { variant: 'outsider', message: NO_PERMISSION },
  { variant: 'applicant', message: NO_PERMISSION },
  { variant: 'confirmed-player', message: NO_PERMISSION },
] as const;
const MALFORMED_ID = 'not-a-ulid';

describe.sequential('参加申請承認Actionの利用者JWT境界', () => {
  test(
    '作成者が申請を承認し、申請者の新しいリクエストで参加者として再取得できる',
    {
      meta: {
        ledger: {
          caseId: 'session-application-approve',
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
          const { sessionId, applicantId } = session;
          const result = await withIntegrationRequest(
            actors['creator-only'],
            journal.ownerTag,
            () => approveApplicationAction(sessionId, applicantId, 'PLAYER'),
          );
          expect(result.success).toBe(true);

          const saved = await snapshot();
          // 承認した PLAYER の分だけ、残りの席がトリガーで1つ減る。
          expect(saved.session).toEqual({
            ...initial.session,
            remaining_seat_count: initial.session.remaining_seat_count - 1,
            updated_at: expect.any(String),
          });
          const pending = initial.participants.find(
            (row) => row.user_id === applicantId,
          );
          expect(
            saved.participants.find((row) => row.user_id === applicantId),
          ).toEqual({
            ...pending,
            participant_status: 'CONFIRMED',
            approved_at: expect.any(String),
            updated_at: expect.any(String),
          });
          expect(
            saved.participants.filter((row) => row.user_id !== applicantId),
          ).toEqual(
            initial.participants.filter((row) => row.user_id !== applicantId),
          );
          expect(vi.mocked(revalidatePath).mock.calls).toEqual([
            [`/sessions/${sessionId}/applications`],
            ...sessionRevalidationCalls(sessionId),
          ]);
          // 応答が届かずに送り直したときは、済んだことを成功として返し、何も変えない
          expect(
            await withIntegrationRequest(
              actors['creator-only'],
              journal.ownerTag,
              () =>
                approveApplicationAction(
                  sessionId,
                  applicantId,
                  'PLAYER',
                  true,
                ),
            ),
          ).toMatchObject({ success: true });
          expect(await snapshot()).toEqual(saved);
          completeIntegrationCheck(evidence, TARGET, 'persist');
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
        { pendingApplicant: true },
      );
    },
  );

  for (const { variant, message } of denied) {
    test(
      `${variant}の承認を拒否し、申請と親状態を保持する`,
      {
        meta: {
          ledger: {
            caseId: 'session-application-approve-deny',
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
                approveApplicationAction(
                  session.sessionId,
                  session.applicantId,
                  'PLAYER',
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
          { pendingApplicant: true },
        );
      },
    );
  }

  for (const { variant, input, message } of [
    {
      variant: 'session-id',
      input: 'session',
      message: '無効なセッションIDです',
    },
    {
      variant: 'applicant-id',
      input: 'applicant',
      message: '無効な利用者IDです',
    },
  ] as const)
    test(
      `形の正しくない${input === 'session' ? 'セッション' : '申請者'}のIDを拒否し、申請を保持する`,
      {
        meta: {
          ledger: {
            caseId: 'session-application-approve-invalid',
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
                input === 'session'
                  ? approveApplicationAction(
                      MALFORMED_ID,
                      session.applicantId,
                      'PLAYER',
                    )
                  : approveApplicationAction(
                      session.sessionId,
                      MALFORMED_ID,
                      'PLAYER',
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
          { pendingApplicant: true },
        );
      },
    );
});
