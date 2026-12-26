import { describe, expect, test } from 'vitest';

import { withdrawFromSessionAction } from '../[id]/actions';
import { approveApplicationAction } from '../[id]/applications/actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

const WITHDRAW =
  'action:src/app/(main)/sessions/[id]/actions.ts#withdrawFromSessionAction';

describe.sequential('GM の辞退', () => {
  test(
    '作成者でない GM が辞退すると、セッションの GM が空になり、GM の枠の申請は作成者だけが承認できる',
    {
      meta: {
        ledger: {
          caseId: 'session-keeper-withdrawal',
          variant: 'keeper-vacates',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          const { actors, session, journal } = fixture;
          const applicantId = actors.applicant.identity.appUserId;
          const keeperId = actors['keeper-only'].identity.appUserId;
          const admin = createIntegrationAdminClient();
          const readKeeper = () =>
            actors['creator-only'].client
              .from('game_sessions')
              .select('keeper_id')
              .eq('game_session_id', session.sessionId)
              .single();
          const approveAs = (kind: 'creator-only' | 'keeper-only') =>
            withIntegrationRequest(actors[kind], journal.ownerTag, () =>
              approveApplicationAction(
                session.sessionId,
                applicantId,
                'KEEPER',
              ),
            );
          // 申請中の人の枠を GM にする
          const changed = await admin
            .from('session_participants')
            .update({ participant_type: 'KEEPER' })
            .eq('session_id', session.sessionId)
            .eq('user_id', applicantId);
          expect(changed.error).toBeNull();
          expect((await readKeeper()).data).toEqual({ keeper_id: keeperId });

          // 作成者でない GM は、作成者と GM を書き換えられない
          for (const managers of [
            { created_by_id: keeperId },
            { keeper_id: applicantId },
          ]) {
            const rejected = await actors['keeper-only'].client
              .from('game_sessions')
              .update(managers)
              .eq('game_session_id', session.sessionId);
            expect(rejected.error?.code).toBe('42501');
          }
          expect(
            (
              await admin
                .from('game_sessions')
                .select('created_by_id, keeper_id')
                .eq('game_session_id', session.sessionId)
                .single()
            ).data,
          ).toEqual({
            created_by_id: actors['creator-only'].identity.appUserId,
            keeper_id: keeperId,
          });

          const withdrawn = await withIntegrationRequest(
            actors['keeper-only'],
            journal.ownerTag,
            () =>
              withdrawFromSessionAction(session.sessionId, {
                reason: '予定が合わなくなりました',
              }),
          );
          expect(withdrawn.success).toBe(true);

          expect((await readKeeper()).data).toEqual({ keeper_id: null });
          expect(await approveAs('keeper-only')).toMatchObject({
            success: false,
            error: { message: 'この操作を行う権限がありません' },
          });
          expect((await approveAs('creator-only')).success).toBe(true);
          expect(
            (
              await actors['creator-only'].client
                .from('session_participants')
                .select('participant_type, participant_status')
                .eq('session_id', session.sessionId)
                .eq('user_id', applicantId)
                .single()
            ).data,
          ).toEqual({
            participant_type: 'KEEPER',
            participant_status: 'CONFIRMED',
          });

          // 確定した GM の行が消えたときは、残っている GM に替わり、いなければ空になる
          for (const { error } of [
            await admin
              .from('session_participants')
              .update({ participant_status: 'CONFIRMED' })
              .eq('session_id', session.sessionId)
              .eq('user_id', keeperId),
            await admin
              .from('game_sessions')
              .update({ keeper_id: keeperId })
              .eq('game_session_id', session.sessionId),
          ]) {
            expect(error).toBeNull();
          }
          expect((await readKeeper()).data).toEqual({ keeper_id: keeperId });
          for (const [removedId, nextId] of [
            [keeperId, applicantId],
            [applicantId, null],
          ] as const) {
            const removed = await admin
              .from('session_participants')
              .delete()
              .eq('session_id', session.sessionId)
              .eq('user_id', removedId);
            expect(removed.error).toBeNull();
            expect((await readKeeper()).data).toEqual({ keeper_id: nextId });
          }
          completeIntegrationCheck(evidence, WITHDRAW, 'persist');
        },
        { session: { pendingApplicant: true } },
      );
    },
  );
});
