import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { randomUUID } from 'node:crypto';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  readFixtureUsers,
  splitFixtureUsers,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withUtcOffsetFallback } from '@/lib/sessionSchedule';

const RPC = 'rpc:record_current_user_login';
const OLD_LOGIN = '2026-01-01T00:00:00';

const toTime = (value: string | null | undefined) =>
  isNil(value) ? null : Date.parse(withUtcOffsetFallback(value));

describe.sequential('最終ログインの記録の利用者JWT境界', () => {
  test(
    'ログインを記録すると、本人の最終ログインだけが今の時刻になる',
    {
      meta: {
        ledger: {
          caseId: 'users-login-record',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { client, identity } = fixture.actors['creator-only'];
          const userId = identity.appUserId;
          // 登録したばかりの人は、登録した時が最終ログインになっている
          const registered = splitFixtureUsers(
            await readFixtureUsers(fixture),
            userId,
          );
          expect(registered.own.lastlogin_at).toBe(registered.own.created_at);

          const { error } = await createIntegrationAdminClient()
            .from('users')
            .update({ lastlogin_at: OLD_LOGIN })
            .eq('user_id', userId);
          expect(error).toBeNull();
          const before = await readFixtureUsers(fixture);

          // 記録する時刻を自分で決めることはできない
          const direct = await client
            .from('users')
            .update({ lastlogin_at: '2030-01-01T00:00:00' })
            .eq('user_id', userId);
          expect(direct.error?.code).toBe('42501');
          expect(await readFixtureUsers(fixture)).toEqual(before);

          const recorded = await client.rpc('record_current_user_login');
          expect(recorded.error).toBeNull();

          const after = splitFixtureUsers(
            await readFixtureUsers(fixture),
            userId,
          );
          const elapsed = Date.now() - (toTime(after.own.lastlogin_at) ?? 0);
          expect(Math.abs(elapsed)).toBeLessThan(60_000);
          expect(after).toEqual({
            own: {
              ...splitFixtureUsers(before, userId).own,
              lastlogin_at: after.own.lastlogin_at,
            },
            others: splitFixtureUsers(before, userId).others,
          });
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    'ログインしていない呼び出しでは、誰の最終ログインも変わらない',
    {
      meta: {
        ledger: {
          caseId: 'users-login-guest-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        async (fixture, evidence) => {
          const before = await readFixtureUsers(fixture);

          const { error } = await fixture.actors.anonymous.client.rpc(
            'record_current_user_login',
          );

          expect(error?.code).toBe('42501');
          expect(await readFixtureUsers(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, RPC, 'authorization');
        },
      );
    },
  );

  test(
    '初回の登録を終えていない人が呼ぶと失敗を返し、誰の最終ログインも変わらない',
    {
      meta: {
        ledger: {
          caseId: 'users-login-unregistered',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          const { client, identity } = fixture.actors.outsider;
          const admin = createIntegrationAdminClient();
          const { own } = splitFixtureUsers(
            await readFixtureUsers(fixture),
            identity.appUserId,
          );
          const linkAuthUser = async (authUserId: string) => {
            const { error } = await admin
              .from('users')
              .update({ auth_user_id: authUserId })
              .eq('user_id', identity.appUserId);
            expect(error).toBeNull();
          };

          // 本人の行を別の認証の利用者に付け替え、認証だけを終えた人と同じ状態にする
          await linkAuthUser(randomUUID());
          try {
            const before = await readFixtureUsers(fixture);

            const { error } = await client.rpc('record_current_user_login');

            expect(error?.code).toBe('P0002');
            expect(await readFixtureUsers(fixture)).toEqual(before);
          } finally {
            await linkAuthUser(own.auth_user_id);
          }
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );
});
