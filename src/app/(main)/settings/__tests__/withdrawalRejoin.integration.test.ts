import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  readIntegrationConnection,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import {
  WITHDRAWAL_RPC,
  withdraw,
} from '@/__tests__/helpers/withdrawalIntegration';

import type { Database } from '@/db/types';

/** 同じメールアドレスの認証の利用者を作り直し、本物の JWT でログインする。 */
const signInAgain = async (email: string) => {
  const { manifest, anonKey } = readIntegrationConnection();
  const password = `${crypto.randomUUID()}Aa1!`;
  const created = await createIntegrationAdminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  const authUserId = created.data.user?.id;
  if (isNil(authUserId)) throw new Error('認証の利用者を作り直せません。');
  const client = createClient<Database>(manifest.apiUrl, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  return { authUserId, client, login: { email, password } };
};

describe.sequential('退会のあと', () => {
  test(
    '同じアカウントでもう一度ログインすると初めての人として登録でき、前の記録は結び付かない',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-rejoin',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        async ({ actors, session }, evidence) => {
          const admin = createIntegrationAdminClient();
          const { client, identity } = actors['confirmed-player'];
          const previousId = identity.appUserId;
          const [auth, row] = await Promise.all([
            admin.auth.admin.getUserById(identity.authUserId),
            admin
              .from('users')
              .select('user_name, discord_account_id')
              .eq('user_id', previousId)
              .single(),
          ]);
          const email = auth.data.user?.email;
          if (isNil(email) || isNil(row.data))
            throw new Error('退会の前の利用者がいません。');
          const { user_name: userName, discord_account_id: discordId } =
            row.data;
          const registration = {
            p_user_name: userName,
            p_nickname: '戻ってきた人',
            p_dm_enabled: false,
          };

          expect((await withdraw(actors['confirmed-player'])).error).toBeNull();
          // 残ったトークンでは、ログインできない利用者を作れない
          const late = await client.rpc('register_current_user', {
            p_user_id: ulid(),
            ...registration,
          });
          expect(late.error?.code).toBe('42501');

          const userId = ulid();
          const again = await signInAgain(email);
          try {
            const signedIn = await again.client.auth.signInWithPassword(
              again.login,
            );
            expect(signedIn.error).toBeNull();
            const unregistered = await again.client.rpc('get_current_user');
            expect(unregistered.data).toEqual([]);

            const registered = await again.client.rpc('register_current_user', {
              p_user_id: userId,
              ...registration,
            });
            expect(registered.error).toBeNull();
            // Discord の番号も、前の利用者に占められていない（identity からの写しは supabase/tests が確かめる）
            const linked = await admin
              .from('users')
              .update({ discord_account_id: discordId })
              .eq('user_id', userId)
              .select('user_id, user_name, auth_user_id, discord_account_id');
            expect(linked.data).toEqual([
              {
                user_id: userId,
                user_name: userName,
                auth_user_id: again.authUserId,
                discord_account_id: discordId,
              },
            ]);

            const { data: participants } = await admin
              .from('session_participants')
              .select('user_id')
              .eq('session_id', session.sessionId);
            const ids = participants?.map(({ user_id }) => user_id);
            expect(ids).toContain(previousId);
            expect(ids).not.toContain(userId);
          } finally {
            await admin.from('users').delete().eq('user_id', userId);
            await admin.auth.admin.deleteUser(again.authUserId);
          }
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.withdraw,
            'persist',
          );
        },
        { session: { phase: 'COMPLETED' } },
      );
    },
  );

  test(
    '未ログインでも、退会に使った受付番号からだけ、退会が済んだことを確かめられる',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-receipt',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        async ({ actors }, evidence) => {
          const { client } = actors.anonymous;
          const withdrawalId = ulid();
          const find = async (id: string) => {
            const { data, error } = await client.rpc('find_withdrawal', {
              p_withdrawal_id: id,
            });
            expect(error).toBeNull();
            return data;
          };
          expect(await find(withdrawalId)).toBeNull();
          expect(
            (await withdraw(actors.outsider, [], withdrawalId)).error,
          ).toBeNull();
          expect(await find(withdrawalId)).toBe(
            actors.outsider.identity.appUserId,
          );
          expect(await find(ulid())).toBeNull();
          completeIntegrationCheck(evidence, WITHDRAWAL_RPC.find, 'response');

          // 番号を知らない人は、番号も退会した人も探せない
          for (const actor of ['anonymous', 'creator-only'] as const) {
            const listed = await actors[actor].client
              .from('users')
              .select('withdrawal_id, withdrawn_at');
            expect(listed.error?.code, actor).toBe('42501');
          }
          completeIntegrationCheck(
            evidence,
            WITHDRAWAL_RPC.find,
            'authorization',
          );
        },
      );
    },
  );
});
