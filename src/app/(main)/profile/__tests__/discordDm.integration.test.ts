import { createClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { updateDiscordDmPreference } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  readIntegrationConnection,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';
import type { Database } from '@/db/types';

const ACTION =
  'action:src/app/(main)/profile/actions.ts#updateDiscordDmPreference';
const RPC = 'rpc:set_current_user_discord_dm';

type Fixture = NotificationIntegrationFixture;

/** fixture の利用者全員の行を、他人の行が変わっていないことまで見るため RLS を通さずに読む。 */
const readUsers = async ({ actors }: Fixture) => {
  const connection = readIntegrationConnection();
  const admin = createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const ids = Object.values(actors).flatMap(({ identity }) =>
    identity.kind === 'anonymous' ? [] : [identity.appUserId],
  );
  const { data, error } = await admin
    .from('users')
    .select('*')
    .in('user_id', ids)
    .order('user_id');
  if (!isNil(error) || data?.length !== ids.length)
    throw new Error('fixtureの利用者の行を読み取れませんでした');
  return data;
};

/** 本人の行と、それ以外の利用者の行に分ける。 */
const splitUsers = (
  users: Awaited<ReturnType<typeof readUsers>>,
  userId: string,
) => {
  const own = users.find(({ user_id }) => user_id === userId);
  if (isNil(own)) throw new Error('本人の行がありません');
  return { own, others: users.filter((user) => user !== own) };
};

/** 指定した利用者の JWT で、画面と同じ Action を呼ぶ。 */
const saveAs = (
  fixture: Fixture,
  kind: keyof Fixture['actors'],
  enabled: boolean,
) =>
  withIntegrationRequest(fixture.actors[kind], fixture.journal.ownerTag, () =>
    updateDiscordDmPreference(enabled),
  );

const appUserId = (fixture: Fixture, kind: NotificationUser) =>
  fixture.actors[kind].identity.appUserId;

describe.sequential('Discord DM通知の設定の利用者JWT境界', () => {
  test(
    '本人が切り替えると、本人の受信設定と回答日時だけが保存される',
    {
      meta: {
        ledger: {
          caseId: 'profile-dm-save',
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
          const userId = appUserId(fixture, 'creator-only');
          const before = splitUsers(await readUsers(fixture), userId);
          expect(before.own).toMatchObject({
            discord_dm_enabled: false,
            discord_dm_answered_at: null,
          });

          expect(await saveAs(fixture, 'creator-only', true)).toEqual({
            success: true,
            data: undefined,
          });

          const accepted = splitUsers(await readUsers(fixture), userId);
          expect(accepted.own).toEqual({
            ...before.own,
            discord_dm_enabled: true,
            discord_dm_answered_at: expect.any(String),
            updated_at: expect.any(String),
          });
          expect(accepted.others).toEqual(before.others);
          expect(revalidatePath).toHaveBeenCalledWith('/profile');

          expect(await saveAs(fixture, 'creator-only', false)).toEqual({
            success: true,
            data: undefined,
          });

          const declined = splitUsers(await readUsers(fixture), userId);
          expect(declined.own.discord_dm_enabled).toBe(false);
          expect(
            Date.parse(declined.own.discord_dm_answered_at ?? ''),
          ).toBeGreaterThan(
            Date.parse(accepted.own.discord_dm_answered_at ?? ''),
          );
          expect(declined.others).toEqual(before.others);
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    'ログインしていない呼び出しで変更しようとすると拒否され、どの利用者の設定も回答日時も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'profile-dm-guest-deny',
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
          const before = await readUsers(fixture);
          const { client } = fixture.actors.anonymous;

          expect(await saveAs(fixture, 'anonymous', true)).toEqual({
            success: false,
            error: { message: '認証されていません' },
          });
          const rpc = await client.rpc('set_current_user_discord_dm', {
            p_enabled: true,
          });
          expect(rpc.error?.code).toBe('42501');
          const direct = await client
            .from('users')
            .update({ discord_dm_enabled: true })
            .eq('user_id', appUserId(fixture, 'creator-only'));
          expect(direct.error?.code).toBe('42501');

          expect(await readUsers(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, ACTION, 'authorization');
          completeIntegrationCheck(evidence, RPC, 'authorization');
        },
      );
    },
  );

  test(
    'ログイン中の利用者が他人の設定と回答日時を直接変えようとすると拒否され、他人の行は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'profile-dm-own-only',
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
          const before = await readUsers(fixture);
          const { client } = fixture.actors.outsider;
          const target = appUserId(fixture, 'creator-only');

          for (const change of [
            { discord_dm_enabled: true },
            { discord_dm_answered_at: '2000-01-01T00:00:00Z' },
          ] as const) {
            for (const userId of [target, appUserId(fixture, 'outsider')]) {
              const updated = await client
                .from('users')
                .update(change)
                .eq('user_id', userId);
              expect(updated.error?.code).toBe('42501');
            }
          }

          // 対象の利用者を渡す口が無いので、他人を指定した呼び出しは関数に届かない
          const named = { p_enabled: true, p_user_id: target };
          const rpc = await client.rpc('set_current_user_discord_dm', named);
          expect(rpc.error?.code).toBe('PGRST202');
          expect(await readUsers(fixture)).toEqual(before);

          // 正しい呼び出しで変わるのも、呼んだ本人の行だけ
          expect((await saveAs(fixture, 'outsider', true)).success).toBe(true);
          const after = await readUsers(fixture);
          const outsider = appUserId(fixture, 'outsider');
          expect(splitUsers(after, outsider).own.discord_dm_enabled).toBe(true);
          expect(splitUsers(after, outsider).others).toEqual(
            splitUsers(before, outsider).others,
          );
          completeIntegrationCheck(evidence, RPC, 'rls');
        },
      );
    },
  );

  test(
    'オン・オフ以外の値で保存しようとすると拒否され、設定も回答日時も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'profile-dm-invalid',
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
          const before = await readUsers(fixture);

          // @ts-expect-error 画面を通さない呼び出しは、型に無い値も送れる
          const result = await saveAs(fixture, 'creator-only', 'true');

          expect(result).toEqual({
            success: false,
            error: {
              message:
                '通知の設定を保存できませんでした。もう一度お試しください',
            },
          });
          expect(await readUsers(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, ACTION, 'validation');
        },
      );
    },
  );

  test(
    '保存が失敗すると、受信設定も回答日時も最後に保存した値のまま残る',
    {
      meta: {
        ledger: {
          caseId: 'profile-dm-atomic',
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
          expect((await saveAs(fixture, 'creator-only', true)).success).toBe(
            true,
          );
          const saved = await readUsers(fixture);

          const failed = await fixture.actors['creator-only'].client.rpc(
            'set_current_user_discord_dm',
            // @ts-expect-error 受信設定の列は NULL を受け付けない
            { p_enabled: null },
          );

          expect(failed.error?.code).toBe('23502');
          expect(await readUsers(fixture)).toEqual(saved);
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
      );
    },
  );
});
