import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { getCurrentUser } from '../currentUser';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  readIntegrationConnection,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { updateUserProfile } from '@/app/(main)/profile/adapter';
import { camelCaseKeys } from '@/lib/supabase/transform';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Database } from '@/db/types';

const RPC = 'rpc:get_current_user';
const PRIVATE_COLUMNS = [
  'auth_user_id',
  'discord_account_id',
  'discord_dm_enabled',
  'discord_dm_answered_at',
] as const;
const PUBLIC_COLUMNS =
  'user_id, user_name, nickname, bio, image, role, favorite_scenarios, lastlogin_at, created_at, updated_at';

const AVATAR_FILE = '8c85bf4ea0a17e2ece14a747121ea01d.png';

type Fixture = NotificationIntegrationFixture;

/** 正解と比べるため、RLS と列の権限を通さずに利用者の行を読む。 */
const readUser = async (userId: string) => {
  const connection = readIntegrationConnection();
  const admin = createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { data } = await admin
    .from('users')
    .select('*')
    .eq('user_id', userId)
    .single();
  if (isNil(data)) throw new Error('fixtureの利用者の行を読み取れませんでした');
  return data;
};

/** 作成者の公開しない列を、DB を直接呼んで読もうとしても拒否され、公開する列は読めることを確かめる。 */
const expectPrivateColumnsDenied = async (
  { actors, session }: Fixture,
  kind: 'anonymous' | 'outsider',
) => {
  const { client } = actors[kind];
  const target = await readUser(actors['creator-only'].identity.appUserId);

  for (const column of PRIVATE_COLUMNS) {
    const direct = await client
      .from('users')
      .select(column)
      .eq('user_id', target.user_id);
    expect(direct.error?.code, `${column} の取得`).toBe('42501');

    // 値を返さなくても、一致したかどうかから推測できる
    const filtered = await client
      .from('users')
      .select('user_id')
      .not(column, 'is', null);
    expect(filtered.error?.code, `${column} の絞り込み`).toBe('42501');

    const embedded = await client
      .from('session_participants')
      .select(`user_id, users(${column})`)
      .eq('session_id', session.sessionId);
    expect(embedded.error?.code, `${column} の埋め込み`).toBe('42501');
  }
  const all = await client
    .from('users')
    .select('*')
    .eq('user_id', target.user_id);
  expect(all.error?.code).toBe('42501');

  const visible = await client
    .from('users')
    .select(PUBLIC_COLUMNS)
    .eq('user_id', target.user_id)
    .single();
  expect(visible.error).toBeNull();
  expect(target).toMatchObject(visible.data ?? { user_id: '読めない' });
};

describe.sequential('利用者の公開しない列の利用者JWT境界', () => {
  test(
    'ログインしていない人は、利用者の公開しない列を読めない',
    {
      meta: {
        ledger: {
          caseId: 'users-private-guest-deny',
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
          await expectPrivateColumnsDenied(fixture, 'anonymous');

          const rpc =
            await fixture.actors.anonymous.client.rpc('get_current_user');
          expect(rpc.error?.code).toBe('42501');
          completeIntegrationCheck(evidence, RPC, 'authorization');
        },
      );
    },
  );

  test(
    'ログイン中の利用者が読める公開しない列は、本人の行のものだけ',
    {
      meta: {
        ledger: {
          caseId: 'users-private-own-only',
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
          await expectPrivateColumnsDenied(fixture, 'outsider');

          const { outsider } = fixture.actors;
          const own = await readUser(outsider.identity.appUserId);
          const rpc = await outsider.client.rpc('get_current_user');
          expect(rpc.data).toEqual([own]);
          const asOutsider = <T>(callback: () => Promise<T>) =>
            withIntegrationRequest(
              outsider,
              fixture.journal.ownerTag,
              callback,
            );
          expect(await asOutsider(getCurrentUser)).toEqual({
            success: true,
            data: camelCaseKeys(own),
          });

          // 認証の ID で本人を絞る更新のポリシーは、その列を読めなくても効く
          const profile = { userName: own.user_name, bio: '自己紹介' };
          expect(
            await asOutsider(() =>
              updateUserProfile(own.user_id, {
                ...profile,
                nickname: '変更後の名前',
              }),
            ),
          ).toEqual({
            success: true,
            data: { ...profile, nickname: '変更後の名前' },
          });
          completeIntegrationCheck(evidence, RPC, 'response');
        },
      );
    },
  );

  test(
    '本人以外は、公開しない列も、画像の値に入る Discord のアカウント ID も読めない',
    {
      meta: {
        ledger: {
          caseId: 'users-private-others-deny',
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
          await expectPrivateColumnsDenied(fixture, 'anonymous');
          await expectPrivateColumnsDenied(fixture, 'outsider');

          const { outsider, 'creator-only': other } = fixture.actors;
          const userId = outsider.identity.appUserId;
          const saveImage = (image: string) =>
            outsider.client
              .from('users')
              .update({ image })
              .eq('user_id', userId)
              .select('image')
              .single();
          const ownPath = `/api/avatars/${userId}/${AVATAR_FILE}`;
          const animatedPath = `/api/avatars/${userId}/a_8c85bf4ea0a17e2ece14a747121ea01d.gif`;
          for (const image of [animatedPath, ownPath]) {
            expect((await saveImage(image)).data).toEqual({ image });
          }

          // 画像は誰でも読めるので、アカウント ID の入る値は保存の時点で拒む
          for (const image of [
            `https://cdn.discordapp.com/avatars/1/${AVATAR_FILE}`,
            `${ownPath}?from=https://cdn.discordapp.com/avatars/1/${AVATAR_FILE}`,
            `/api/avatars/1/${AVATAR_FILE}`,
            `/api/avatars/${other.identity.appUserId}/${AVATAR_FILE}`,
          ]) {
            expect((await saveImage(image)).error?.code, image).toBe('23514');
          }
          expect((await readUser(userId)).image).toBe(ownPath);
          completeIntegrationCheck(evidence, RPC, 'validation');
        },
      );
    },
  );
});
