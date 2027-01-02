import { redirect } from 'next/navigation';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import { loadWithdrawalSessions, withdraw } from '../withdrawalActions';

import {
  failNextBucketOperation,
  integrationBucket,
  storedObjects,
} from '@/__tests__/helpers/integrationBucket';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { createIntegrationAdminClient } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { participant } from '@/__tests__/helpers/sessionsIntegration';
import { withWithdrawalSessions } from '@/__tests__/helpers/withdrawalIntegration';
import { getOwnProfile } from '@/lib/ownProfile';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

const ACTION = 'action:src/app/(main)/settings/withdrawalActions.ts';
const WITHDRAW = `${ACTION}#withdraw`;
const LOAD = `${ACTION}#loadWithdrawalSessions`;

/** 画面が送るものと同じ形の、退会の依頼。 */
const request = (confirmedCancelIds: string[] = []) => ({
  withdrawalId: ulid(),
  confirmedCancelIds,
});

const putAvatar = (userId: string) =>
  integrationBucket.put(`avatars/${userId}/icon.webp`, new ArrayBuffer(1), {
    httpMetadata: { contentType: 'image/webp' },
  });
const storedKeys = () => storedObjects().map(({ key }) => key);

/** 退会したかを、DB に残る印で確かめる。 */
const isWithdrawn = async (userId: string) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('users')
    .select('withdrawn_at')
    .eq('user_id', userId)
    .single();
  if (isNil(data)) throw error;
  return !isNil(data.withdrawn_at);
};

const asActor = <T>(
  { actors, journal }: ScenarioSearchIntegrationFixture,
  actor: 'anonymous' | 'outsider' | 'creator-only',
  operation: () => Promise<T>,
) => withIntegrationRequest(actors[actor], journal.ownerTag, operation);

const CREATOR_KEEPER = participant('creator-only', 'KEEPER');
const FAILED = { success: false, error: { message: '退会できませんでした' } };

describe.sequential('画面からの退会の処理', () => {
  test(
    '退会すると、画像もログインも残らずにトップへ移り、応答が届かずに送り直しても成功になる',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-action',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withWithdrawalSessions(
        context,
        'creator-only',
        [
          {
            session_name: '1人で主催する卓',
            participants: [CREATOR_KEEPER, participant('outsider', 'PLAYER')],
          },
        ],
        async (fixture, evidence) => {
          const userId = fixture.actors['creator-only'].identity.appUserId;
          const otherId = fixture.actors.outsider.identity.appUserId;
          await putAvatar(userId);
          await putAvatar(otherId);

          await asActor(fixture, 'creator-only', async () => {
            const sessions = await loadWithdrawalSessions();
            if (!sessions.success) throw new Error(sessions.error.message);
            expect(sessions.data).toMatchObject([
              {
                sessionName: '1人で主催する卓',
                date: null,
                willCancel: true,
                roles: ['host', 'KEEPER'],
                isPending: false,
                confirmedCount: 1,
                pendingCount: 0,
              },
            ]);
            completeIntegrationCheck(evidence, LOAD, 'response');

            const input = request(
              sessions.data.map(({ sessionId }) => sessionId),
            );
            expect(await withdraw(input)).toBeUndefined();
            expect(redirect).toHaveBeenLastCalledWith('/');
            expect(await isWithdrawn(userId)).toBe(true);
            expect(storedKeys()).toEqual([`avatars/${otherId}/icon.webp`]);
            expect(await getOwnProfile()).toMatchObject({ status: 'guest' });

            // ログインが無くなったあとの送り直し
            expect(await withdraw(input)).toBeUndefined();
            expect(redirect).toHaveBeenCalledTimes(2);
          });
          expect(await isWithdrawn(otherId)).toBe(false);
          completeIntegrationCheck(evidence, WITHDRAW, 'persist');
        },
      );
    },
  );

  test(
    '画像を消せなくても、退会は済んでトップへ移る',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-action-image-failure',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withWithdrawalSessions(
        context,
        'outsider',
        [],
        async (fixture, evidence) => {
          const userId = fixture.actors.outsider.identity.appUserId;
          await putAvatar(userId);
          failNextBucketOperation('delete');

          await asActor(fixture, 'outsider', async () => {
            expect(await withdraw(request())).toBeUndefined();
            expect(redirect).toHaveBeenCalledExactlyOnceWith('/');
            expect(await getOwnProfile()).toMatchObject({ status: 'guest' });
          });
          expect(await isWithdrawn(userId)).toBe(true);
          completeIntegrationCheck(evidence, WITHDRAW, 'persist');
        },
      );
    },
  );

  test(
    '見せていないセッションが中止になる退会は、画像もログインも消さずに、セッションが増えたことを返す',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-action-rejected',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withWithdrawalSessions(
        context,
        'creator-only',
        [{ session_name: '見せていない卓', participants: [CREATOR_KEEPER] }],
        async (fixture, evidence) => {
          const userId = fixture.actors['creator-only'].identity.appUserId;
          await putAvatar(userId);

          await asActor(fixture, 'creator-only', async () => {
            // 受付番号の形が違うと、DB に問い合わせずに断る
            expect(await withdraw({ ...request(), withdrawalId: '1' })).toEqual(
              FAILED,
            );
            expect(await withdraw(request())).toEqual({
              success: false,
              error: {
                message: '中止になるセッションが増えました',
                isSessionsChanged: true,
              },
            });
            expect(redirect).not.toHaveBeenCalled();
            expect(await getOwnProfile()).toMatchObject({
              status: 'registered',
            });
          });
          expect(await isWithdrawn(userId)).toBe(false);
          expect(storedKeys()).toEqual([`avatars/${userId}/icon.webp`]);
          completeIntegrationCheck(evidence, WITHDRAW, 'validation');
          completeIntegrationCheck(evidence, WITHDRAW, 'atomicity');
        },
      );
    },
  );

  test(
    '未ログインでは、セッションを読むことも退会することもできない',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-action-access',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withWithdrawalSessions(
        context,
        'anonymous',
        [],
        async (fixture, evidence) => {
          const userId = fixture.actors.outsider.identity.appUserId;
          await putAvatar(userId);

          await asActor(fixture, 'anonymous', async () => {
            expect(await loadWithdrawalSessions()).toEqual({
              success: false,
              error: { message: 'セッションを読み込めませんでした' },
            });
            expect(await withdraw(request())).toEqual(FAILED);
            expect(redirect).not.toHaveBeenCalled();
          });
          expect(await isWithdrawn(userId)).toBe(false);
          expect(storedKeys()).toEqual([`avatars/${userId}/icon.webp`]);
          completeIntegrationCheck(evidence, LOAD, 'authorization');
          completeIntegrationCheck(evidence, WITHDRAW, 'authorization');
        },
      );
    },
  );
});
