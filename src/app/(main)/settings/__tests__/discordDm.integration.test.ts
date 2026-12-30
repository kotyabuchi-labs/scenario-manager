import { revalidatePath } from 'next/cache';
import { describe, expect, test } from 'vitest';

import { updateDiscordDmKind, updateDiscordDmPreference } from '../actions';
import { getSettingsViewModel } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  readFixtureUsers,
  splitFixtureUsers,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const ACTION =
  'action:src/app/(main)/settings/actions.ts#updateDiscordDmPreference';
const KIND_ACTION =
  'action:src/app/(main)/settings/actions.ts#updateDiscordDmKind';
const RPC = 'rpc:set_current_user_discord_dm';

type Fixture = NotificationIntegrationFixture;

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

/** 指定した利用者の JWT で、種類ごとの受け取りを画面と同じ Action で保存する。 */
const saveKindAs = (
  fixture: Fixture,
  kind: keyof Fixture['actors'],
  input: Parameters<typeof updateDiscordDmKind>[0],
) =>
  withIntegrationRequest(fixture.actors[kind], fixture.journal.ownerTag, () =>
    updateDiscordDmKind(input),
  );

/** fixture の利用者が受け取らないと決めた種類を、管理者の権限で読む。 */
const readOptOuts = async (fixture: Fixture) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('notification_opt_outs')
    .select('user_id, channel, kind')
    .in('user_id', [
      appUserId(fixture, 'creator-only'),
      appUserId(fixture, 'outsider'),
    ])
    .order('user_id')
    .order('kind');
  expect(error).toBeNull();
  return data;
};

/** 種類を1つ受け取らないと決めた状態で操作し、終わりに行を消す。 */
const withCreatorOptOut = async (
  fixture: Fixture,
  operation: (row: {
    user_id: string;
    channel: 'DISCORD_DM';
    kind: 'SESSION_DAY_BEFORE';
  }) => Promise<void>,
) => {
  const row = {
    user_id: appUserId(fixture, 'creator-only'),
    channel: 'DISCORD_DM',
    kind: 'SESSION_DAY_BEFORE',
  } as const;
  const optOuts = () =>
    createIntegrationAdminClient().from('notification_opt_outs');
  expect((await optOuts().insert(row)).error).toBeNull();
  try {
    await operation(row);
  } finally {
    const removed = await optOuts()
      .delete()
      .in('user_id', [row.user_id, appUserId(fixture, 'outsider')]);
    expect(removed.error).toBeNull();
  }
};

describe.sequential('Discord DM通知の設定の利用者JWT境界', () => {
  test(
    '本人が切り替えると、本人の受信設定と回答日時だけが保存される',
    {
      meta: {
        ledger: {
          caseId: 'settings-dm-save',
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
          const before = splitFixtureUsers(
            await readFixtureUsers(fixture),
            userId,
          );
          expect(before.own).toMatchObject({
            discord_dm_enabled: false,
            discord_dm_answered_at: null,
          });

          expect(await saveAs(fixture, 'creator-only', true)).toEqual({
            success: true,
            data: undefined,
          });

          const accepted = splitFixtureUsers(
            await readFixtureUsers(fixture),
            userId,
          );
          expect(accepted.own).toEqual({
            ...before.own,
            discord_dm_enabled: true,
            discord_dm_answered_at: expect.any(String),
            updated_at: expect.any(String),
          });
          expect(accepted.others).toEqual(before.others);
          expect(revalidatePath).toHaveBeenCalledWith('/settings');

          expect(await saveAs(fixture, 'creator-only', false)).toEqual({
            success: true,
            data: undefined,
          });

          const declined = splitFixtureUsers(
            await readFixtureUsers(fixture),
            userId,
          );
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
          caseId: 'settings-dm-guest-deny',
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
          const { client } = fixture.actors.anonymous;

          expect(await saveAs(fixture, 'anonymous', true)).toEqual({
            success: false,
            error: { reason: 'unauthenticated', message: 'ログインが必要です' },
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

          expect(await readFixtureUsers(fixture)).toEqual(before);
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
          caseId: 'settings-dm-own-only',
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
          const before = await readFixtureUsers(fixture);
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
          expect(await readFixtureUsers(fixture)).toEqual(before);

          // 正しい呼び出しで変わるのも、呼んだ本人の行だけ
          expect((await saveAs(fixture, 'outsider', true)).success).toBe(true);
          const after = await readFixtureUsers(fixture);
          const outsider = appUserId(fixture, 'outsider');
          expect(
            splitFixtureUsers(after, outsider).own.discord_dm_enabled,
          ).toBe(true);
          expect(splitFixtureUsers(after, outsider).others).toEqual(
            splitFixtureUsers(before, outsider).others,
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
          caseId: 'settings-dm-invalid',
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
          const before = await readFixtureUsers(fixture);

          // @ts-expect-error 画面を通さない呼び出しは、型に無い値も送れる
          const result = await saveAs(fixture, 'creator-only', 'true');

          expect(result).toEqual({
            success: false,
            error: {
              message:
                '通知の設定を保存できませんでした。もう一度お試しください',
            },
          });
          expect(await readFixtureUsers(fixture)).toEqual(before);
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
          caseId: 'settings-dm-atomic',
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
          const saved = await readFixtureUsers(fixture);

          const failed = await fixture.actors['creator-only'].client.rpc(
            'set_current_user_discord_dm',
            // @ts-expect-error 受信設定の列は NULL を受け付けない
            { p_enabled: null },
          );

          expect(failed.error?.code).toBe('23502');
          expect(await readFixtureUsers(fixture)).toEqual(saved);
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
      );
    },
  );

  test(
    '種類を切り替えると本人のその種類だけが保存され、全体をオフにしてから戻しても残る',
    {
      meta: {
        ledger: {
          caseId: 'settings-dm-kind-save',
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
          const user_id = appUserId(fixture, 'creator-only');
          const shownOptOuts = () =>
            withIntegrationRequest(
              fixture.actors['creator-only'],
              fixture.journal.ownerTag,
              async () => {
                const settings = await getSettingsViewModel();
                return settings.status === 'registered'
                  ? [...settings.discordDmOptOuts].sort()
                  : settings.status;
              },
            );
          const saved = { success: true, data: undefined };
          const usersBefore = await readFixtureUsers(fixture);
          expect(await shownOptOuts()).toEqual([]);

          for (const kind of [
            'SESSION_HOUR_BEFORE',
            'DATE_NOT_CONFIRMED',
            // 別のタブで先にオフにしていても、同じ結果になる
            'SESSION_HOUR_BEFORE',
          ] as const)
            expect(
              await saveKindAs(fixture, 'creator-only', {
                kind,
                enabled: false,
              }),
            ).toEqual(saved);
          expect(revalidatePath).toHaveBeenCalledWith('/settings');
          expect(await readOptOuts(fixture)).toEqual([
            { user_id, channel: 'DISCORD_DM', kind: 'SESSION_HOUR_BEFORE' },
            { user_id, channel: 'DISCORD_DM', kind: 'DATE_NOT_CONFIRMED' },
          ]);
          expect(await readFixtureUsers(fixture)).toEqual(usersBefore);

          for (const enabled of [true, false, true])
            expect(await saveAs(fixture, 'creator-only', enabled)).toEqual(
              saved,
            );
          expect(await shownOptOuts()).toEqual([
            'DATE_NOT_CONFIRMED',
            'SESSION_HOUR_BEFORE',
          ]);

          for (const kind of [
            'SESSION_HOUR_BEFORE',
            'SESSION_HOUR_BEFORE',
          ] as const)
            expect(
              await saveKindAs(fixture, 'creator-only', {
                kind,
                enabled: true,
              }),
            ).toEqual(saved);
          expect(await shownOptOuts()).toEqual(['DATE_NOT_CONFIRMED']);
          expect(
            await saveKindAs(fixture, 'creator-only', {
              kind: 'DATE_NOT_CONFIRMED',
              enabled: true,
            }),
          ).toEqual(saved);
          expect(await readOptOuts(fixture)).toEqual([]);
          completeIntegrationCheck(evidence, KIND_ACTION, 'persist');
        },
      );
    },
  );

  test(
    'ログインしていない呼び出しでは、種類ごとの設定を読むことも変えることもできない',
    {
      meta: {
        ledger: {
          caseId: 'settings-dm-kind-guest-deny',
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
          await withCreatorOptOut(fixture, async (row) => {
            const { client } = fixture.actors.anonymous;
            for (const enabled of [true, false])
              expect(
                await saveKindAs(fixture, 'anonymous', {
                  kind: 'SESSION_DAY_BEFORE',
                  enabled,
                }),
              ).toEqual({
                success: false,
                error: {
                  reason: 'unauthenticated',
                  message: 'ログインが必要です',
                },
              });
            const optOuts = () => client.from('notification_opt_outs');
            for (const { error } of [
              await optOuts().select('kind'),
              await optOuts().insert({ ...row, kind: 'SESSION_HOUR_BEFORE' }),
              await optOuts().delete().eq('user_id', row.user_id),
            ])
              expect(error?.code).toBe('42501');
            expect(await readOptOuts(fixture)).toEqual([row]);
          });
          completeIntegrationCheck(evidence, KIND_ACTION, 'authorization');
        },
      );
    },
  );

  test(
    'ログイン中の利用者が他人の種類ごとの設定を直接読む・足す・消すことはできない',
    {
      meta: {
        ledger: {
          caseId: 'settings-dm-kind-own-only',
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
          await withCreatorOptOut(fixture, async (row) => {
            const optOuts = () =>
              fixture.actors.outsider.client.from('notification_opt_outs');

            expect(await optOuts().select('kind')).toMatchObject({
              data: [],
              error: null,
            });
            const inserted = await optOuts().insert({
              ...row,
              kind: 'SESSION_HOUR_BEFORE',
            });
            expect(inserted.error?.code).toBe('42501');
            // 見えない行の削除は、エラーにならずに何も消さない
            const removed = await optOuts()
              .delete()
              .eq('user_id', row.user_id)
              .select('kind');
            expect(removed).toMatchObject({ data: [], error: null });
            // 行の持ち主は、自分の行でも書き換えられない
            const moved = await optOuts()
              .update({ user_id: row.user_id })
              .eq('user_id', appUserId(fixture, 'outsider'));
            expect(moved.error?.code).toBe('42501');
            expect(await readOptOuts(fixture)).toEqual([row]);

            // 正しい呼び出しで変わるのも、呼んだ本人の行だけ
            for (const enabled of [false, true]) {
              const saved = await saveKindAs(fixture, 'outsider', {
                kind: 'SESSION_DAY_BEFORE',
                enabled,
              });
              expect(saved.success).toBe(true);
            }
            expect(await readOptOuts(fixture)).toEqual([row]);
          });
          completeIntegrationCheck(evidence, KIND_ACTION, 'authorization');
        },
      );
    },
  );

  test(
    '決まっていない種類やオン・オフ以外の値では保存できず、種類ごとの設定は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'settings-dm-kind-invalid',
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
          for (const input of [
            { kind: 'SESSION_INVITED', enabled: false },
            { kind: 'SESSION_DAY_BEFORE', enabled: 'false' },
            { kind: 'SESSION_DAY_BEFORE' },
          ])
            expect(
              // @ts-expect-error 画面を通さない呼び出しは、型に無い値も送れる
              await saveKindAs(fixture, 'creator-only', input),
            ).toEqual({
              success: false,
              error: {
                message:
                  '通知の設定を保存できませんでした。もう一度お試しください',
              },
            });
          expect(await readOptOuts(fixture)).toEqual([]);
          completeIntegrationCheck(evidence, KIND_ACTION, 'validation');
        },
      );
    },
  );
});
