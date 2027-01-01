import { revalidatePath } from 'next/cache';
import { describe, expect, test } from 'vitest';

import { disablePush, enablePush, updatePushKind } from '../pushActions';
import { getSettingsViewModel } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import {
  readOptOuts,
  withCreatorOptOut,
} from '@/__tests__/helpers/notificationOptOuts';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const ENABLE = 'action:src/app/(main)/settings/pushActions.ts#enablePush';
const DISABLE = 'action:src/app/(main)/settings/pushActions.ts#disablePush';

const KIND = 'action:src/app/(main)/settings/pushActions.ts#updatePushKind';

const SAVE_RPC = 'rpc:save_push_subscription';
const DELETE_RPC = 'rpc:delete_push_subscription';
const HAS_RPC = 'rpc:has_push_subscription';
const REMINDER_RPC = 'rpc:enqueue_push_reminders';
const CLAIM_RPC = 'rpc:claim_push_delivery';
const COUNT_RPC = 'rpc:count_pending_push_deliveries';

type Fixture = NotificationIntegrationFixture;

const SAVED = { success: true, data: undefined };
const KEYS = { p256dh: 'BPublicKey', auth: 'authSecret' };

const appUserId = (fixture: Fixture, kind: NotificationUser) =>
  fixture.actors[kind].identity.appUserId;

/** この case だけの届け先。名前ごとに別のブラウザとして扱う。 */
const browserOf = (fixture: Fixture, name: string) => ({
  endpoint: `https://push.example.test/${appUserId(fixture, 'creator-only')}/${name}`,
  keys: KEYS,
});

/** 1つのブラウザとして続けて操作する。オンにしたブラウザの Cookie は、この中だけで残る。 */
const inBrowser = <T>(
  fixture: Fixture,
  kind: keyof Fixture['actors'],
  operation: () => Promise<T>,
) =>
  withIntegrationRequest(
    fixture.actors[kind],
    fixture.journal.ownerTag,
    operation,
  );

const subscriptions = () =>
  createIntegrationAdminClient().from('push_subscriptions');

/** fixture の利用者の届け先を、管理者の権限で読む。 */
const readSubscriptions = async (fixture: Fixture) => {
  const { data, error } = await subscriptions()
    .select('user_id, endpoint, p256dh, auth')
    .in('user_id', [
      appUserId(fixture, 'creator-only'),
      appUserId(fixture, 'outsider'),
    ])
    .order('endpoint');
  expect(error).toBeNull();
  return data;
};

const rowOf = (fixture: Fixture, kind: NotificationUser, name: string) => ({
  user_id: appUserId(fixture, kind),
  endpoint: browserOf(fixture, name).endpoint,
  ...KEYS,
});

/** 作成者の届け先の行を1つ作る。 */
const addCreatorSubscription = async (fixture: Fixture) => {
  const { data, error } = await subscriptions()
    .insert(rowOf(fixture, 'creator-only', 'mine'))
    .select('subscription_id')
    .single();
  if (error !== null) throw error;
  return data.subscription_id;
};

/** 届け先が残る操作をし、終わりに消す。残っていると、fixture は利用者を消せない。 */
const withSubscriptions = async (
  fixture: Fixture,
  operation: () => Promise<void>,
) => {
  try {
    await operation();
  } finally {
    const removed = await subscriptions()
      .delete()
      .in('user_id', [
        appUserId(fixture, 'creator-only'),
        appUserId(fixture, 'outsider'),
      ]);
    expect(removed.error).toBeNull();
  }
};

describe.sequential('プッシュ通知の届け先の利用者JWT境界', () => {
  test(
    'オンにしたブラウザだけが本人の届け先になり、オフにするとそのブラウザだけが外れる',
    {
      meta: {
        ledger: {
          caseId: 'settings-push-save',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        (fixture, evidence) =>
          withSubscriptions(fixture, async () => {
            const shown = async () => {
              const settings = await getSettingsViewModel();
              return settings.status === 'registered'
                ? settings.isPushRegistered
                : settings.status;
            };
            await addCreatorSubscription(fixture);
            const mine = rowOf(fixture, 'creator-only', 'mine');

            await inBrowser(fixture, 'creator-only', async () => {
              expect(await shown()).toBe(false);

              // 送り直しても、同じブラウザの届け先は増えない
              for (let times = 0; times < 2; times += 1)
                expect(await enablePush(browserOf(fixture, 'a'))).toEqual(
                  SAVED,
                );
              expect(revalidatePath).toHaveBeenCalledWith('/settings');
              expect(await shown()).toBe(true);
              expect(await readSubscriptions(fixture)).toEqual([
                rowOf(fixture, 'creator-only', 'a'),
                mine,
              ]);

              // ブラウザが登録をやり直すと、前の届け先と入れ替わる
              expect(await enablePush(browserOf(fixture, 'b'))).toEqual(SAVED);
              expect(await readSubscriptions(fixture)).toEqual([
                rowOf(fixture, 'creator-only', 'b'),
                mine,
              ]);
              completeIntegrationCheck(evidence, ENABLE, 'persist');
              completeIntegrationCheck(evidence, SAVE_RPC, 'persist');

              for (let times = 0; times < 2; times += 1)
                expect(await disablePush()).toEqual(SAVED);
              expect(await shown()).toBe(false);
              expect(await readSubscriptions(fixture)).toEqual([mine]);
              completeIntegrationCheck(evidence, DISABLE, 'persist');
              completeIntegrationCheck(evidence, DELETE_RPC, 'persist');
              completeIntegrationCheck(evidence, HAS_RPC, 'response');
            });
          }),
      );
    },
  );

  test(
    'ログインしていない呼び出しでは、届け先を読むことも変えることもできない',
    {
      meta: {
        ledger: {
          caseId: 'settings-push-guest-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        (fixture, evidence) =>
          withSubscriptions(fixture, async () => {
            const id = await addCreatorSubscription(fixture);
            const before = await readSubscriptions(fixture);
            const { client } = fixture.actors.anonymous;
            const denied = {
              success: false,
              error: {
                reason: 'unauthenticated',
                message: 'ログインが必要です',
              },
            };

            await inBrowser(fixture, 'anonymous', async () => {
              expect(await enablePush(browserOf(fixture, 'a'))).toEqual(denied);
              expect(await disablePush()).toEqual(denied);
            });
            for (const { error } of [
              await client.rpc('save_push_subscription', {
                p_endpoint: browserOf(fixture, 'a').endpoint,
                p_p256dh: KEYS.p256dh,
                p_auth: KEYS.auth,
              }),
              await client.rpc('delete_push_subscription', {
                p_subscription_id: id,
              }),
              await client.rpc('has_push_subscription', {
                p_subscription_id: id,
              }),
              await client.from('push_subscriptions').select('endpoint'),
              await client.from('push_deliveries').select('payload'),
              await client.rpc('count_pending_push_deliveries'),
              await client.rpc('claim_push_delivery'),
              await client.rpc('enqueue_push_reminders', { p_reminders: [] }),
            ])
              expect(error?.code).toBe('42501');

            expect(await readSubscriptions(fixture)).toEqual(before);
            completeIntegrationCheck(evidence, ENABLE, 'authorization');
            completeIntegrationCheck(evidence, DISABLE, 'authorization');
            for (const rpc of [
              SAVE_RPC,
              DELETE_RPC,
              HAS_RPC,
              CLAIM_RPC,
              COUNT_RPC,
              REMINDER_RPC,
            ])
              completeIntegrationCheck(evidence, rpc, 'authorization');
          }),
      );
    },
  );

  test(
    'ログイン中の利用者が、他人の届け先を読む・足す・消すことはできない',
    {
      meta: {
        ledger: {
          caseId: 'settings-push-own-only',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        (fixture, evidence) =>
          withSubscriptions(fixture, async () => {
            const id = await addCreatorSubscription(fixture);
            const before = await readSubscriptions(fixture);
            const { client } = fixture.actors.outsider;

            // 他人の届け先の ID を知っていても、本人のものとしては扱われない
            const shown = await client.rpc('has_push_subscription', {
              p_subscription_id: id,
            });
            expect(shown).toMatchObject({ data: false, error: null });
            const removed = await client.rpc('delete_push_subscription', {
              p_subscription_id: id,
            });
            expect(removed.error).toBeNull();
            for (const { error } of [
              await client.from('push_subscriptions').select('endpoint'),
              await client
                .from('push_subscriptions')
                .insert(rowOf(fixture, 'creator-only', 'a')),
              await client
                .from('push_subscriptions')
                .delete()
                .eq('subscription_id', id),
              await client.from('push_deliveries').select('payload'),
              await client.rpc('count_pending_push_deliveries'),
              await client.rpc('claim_push_delivery'),
              await client.rpc('enqueue_push_reminders', { p_reminders: [] }),
            ])
              expect(error?.code).toBe('42501');
            expect(await readSubscriptions(fixture)).toEqual(before);

            // 正しい呼び出しで変わるのも、呼んだ本人の届け先だけ
            await inBrowser(fixture, 'outsider', async () => {
              expect(await enablePush(browserOf(fixture, 'a'))).toEqual(SAVED);
              expect(await readSubscriptions(fixture)).toEqual([
                rowOf(fixture, 'outsider', 'a'),
                ...(before ?? []),
              ]);
              expect(await disablePush()).toEqual(SAVED);
            });
            expect(await readSubscriptions(fixture)).toEqual(before);
            completeIntegrationCheck(evidence, ENABLE, 'authorization');
            completeIntegrationCheck(evidence, DISABLE, 'authorization');
            completeIntegrationCheck(evidence, SAVE_RPC, 'rls');
            completeIntegrationCheck(evidence, DELETE_RPC, 'rls');
            completeIntegrationCheck(evidence, CLAIM_RPC, 'rls');
            completeIntegrationCheck(evidence, REMINDER_RPC, 'rls');
            completeIntegrationCheck(evidence, HAS_RPC, 'authorization');
            completeIntegrationCheck(evidence, COUNT_RPC, 'authorization');
          }),
      );
    },
  );

  test(
    '同じブラウザで別の利用者がオンにすると、届け先はその利用者だけのものになる',
    {
      meta: {
        ledger: {
          caseId: 'settings-push-one-owner',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        (fixture, evidence) =>
          withSubscriptions(fixture, async () => {
            const before = await addCreatorSubscription(fixture);
            const taken = browserOf(fixture, 'mine');

            // 保存できなければ、前の利用者の届け先も外れない
            const failed = await fixture.actors.outsider.client.rpc(
              'save_push_subscription',
              { p_endpoint: taken.endpoint, p_p256dh: KEYS.p256dh, p_auth: '' },
            );
            expect(failed.error?.code).toBe('23514');
            expect(await readSubscriptions(fixture)).toEqual([
              rowOf(fixture, 'creator-only', 'mine'),
            ]);
            completeIntegrationCheck(evidence, SAVE_RPC, 'atomicity');

            const result = await inBrowser(fixture, 'outsider', () =>
              enablePush(taken),
            );

            expect(result).toEqual(SAVED);
            expect(await readSubscriptions(fixture)).toEqual([
              rowOf(fixture, 'outsider', 'mine'),
            ]);
            // 前の利用者に送る予定が残っていても届かないよう、行ごと作り直す
            const replaced = await subscriptions()
              .select('subscription_id')
              .eq('subscription_id', before);
            expect(replaced).toMatchObject({ data: [], error: null });
            completeIntegrationCheck(evidence, ENABLE, 'persist');
          }),
      );
    },
  );

  test(
    'ブラウザが返す形でない届け先では保存できない',
    {
      meta: {
        ledger: {
          caseId: 'settings-push-invalid',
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
          const valid = browserOf(fixture, 'a');
          await inBrowser(fixture, 'creator-only', async () => {
            for (const input of [
              { ...valid, endpoint: 'http://push.example.test/a' },
              { ...valid, endpoint: `${valid.endpoint}${'a'.repeat(2048)}` },
              { ...valid, keys: { ...KEYS, auth: '' } },
              { ...valid, keys: { ...KEYS, p256dh: 'not base64url' } },
            ])
              expect(await enablePush(input)).toEqual({
                success: false,
                error: { message: 'プッシュ通知をオンにできませんでした' },
              });
          });
          // 画面を通さずに保存の関数を直接呼んでも、表の制約で断る
          for (const change of [
            { p_endpoint: 'http://push.example.test/a' },
            { p_endpoint: `${valid.endpoint}${'a'.repeat(2048)}` },
            { p_auth: '' },
            { p_p256dh: 'a'.repeat(201) },
          ]) {
            const saved = await fixture.actors['creator-only'].client.rpc(
              'save_push_subscription',
              {
                p_endpoint: valid.endpoint,
                p_p256dh: KEYS.p256dh,
                p_auth: KEYS.auth,
                ...change,
              },
            );
            expect(saved.error?.code).toBe('23514');
          }
          expect(await readSubscriptions(fixture)).toEqual([]);
          completeIntegrationCheck(evidence, ENABLE, 'validation');
          completeIntegrationCheck(evidence, SAVE_RPC, 'validation');
        },
      );
    },
  );
});

describe.sequential('プッシュ通知の種類ごとの設定の利用者JWT境界', () => {
  test(
    '種類を切り替えると、Discord DM通知の設定を変えずに、本人のその種類だけが保存される',
    {
      meta: {
        ledger: {
          caseId: 'settings-push-kind-save',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        (fixture, evidence) =>
          withSubscriptions(fixture, async () => {
            await withCreatorOptOut(fixture, 'DISCORD_DM', async (dm) => {
              const shown = async () => {
                const settings = await getSettingsViewModel();
                return settings.status === 'registered'
                  ? {
                      push: settings.pushOptOuts,
                      dm: settings.discordDmOptOuts,
                    }
                  : settings.status;
              };
              const push = (kind: 'SESSION_DAY_BEFORE' | 'VIDEO') => ({
                ...dm,
                channel: 'WEB_PUSH',
                kind,
              });
              const stored = async () => {
                const rows = await readOptOuts(fixture);
                return new Set(
                  rows?.map(({ channel, kind }) => `${channel} ${kind}`),
                );
              };
              const expected = (...rows: { channel: string; kind: string }[]) =>
                new Set(rows.map(({ channel, kind }) => `${channel} ${kind}`));

              await inBrowser(fixture, 'creator-only', async () => {
                expect(await shown()).toEqual({ push: [], dm: [dm.kind] });

                for (const kind of [
                  'VIDEO',
                  'SESSION_DAY_BEFORE',
                  // 別のブラウザで先にオフにしていても、同じ結果になる
                  'VIDEO',
                ] as const)
                  expect(
                    await updatePushKind({ kind, enabled: false }),
                  ).toEqual(SAVED);
                expect(revalidatePath).toHaveBeenCalledWith('/settings');
                expect(await readOptOuts(fixture)).toHaveLength(3);
                expect(await stored()).toEqual(
                  expected(dm, push('VIDEO'), push('SESSION_DAY_BEFORE')),
                );

                // ブラウザのオン・オフを切り替えても、種類の設定は変わらない
                expect(await enablePush(browserOf(fixture, 'a'))).toEqual(
                  SAVED,
                );
                expect(await disablePush()).toEqual(SAVED);

                for (let times = 0; times < 2; times += 1)
                  expect(
                    await updatePushKind({
                      kind: 'SESSION_DAY_BEFORE',
                      enabled: true,
                    }),
                  ).toEqual(SAVED);
                expect(await stored()).toEqual(expected(dm, push('VIDEO')));
              });
              // 同じ利用者の別のブラウザにも、同じ設定が出る
              await inBrowser(fixture, 'creator-only', async () =>
                expect(await shown()).toEqual({
                  push: ['VIDEO'],
                  dm: [dm.kind],
                }),
              );
            });
            completeIntegrationCheck(evidence, KIND, 'persist');
          }),
      );
    },
  );

  test(
    'ログインしていない呼び出しでは、種類ごとの設定を読むことも変えることもできない',
    {
      meta: {
        ledger: {
          caseId: 'settings-push-kind-guest-deny',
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
          await withCreatorOptOut(fixture, 'WEB_PUSH', async (row) => {
            await inBrowser(fixture, 'anonymous', async () => {
              for (const enabled of [true, false])
                expect(
                  await updatePushKind({ kind: row.kind, enabled }),
                ).toEqual({
                  success: false,
                  error: {
                    reason: 'unauthenticated',
                    message: 'ログインが必要です',
                  },
                });
            });
            const optOuts = () =>
              fixture.actors.anonymous.client.from('notification_opt_outs');
            for (const { error } of [
              await optOuts().select('kind'),
              await optOuts().insert({ ...row, kind: 'VIDEO' }),
              await optOuts().delete().eq('user_id', row.user_id),
            ])
              expect(error?.code).toBe('42501');
            expect(await readOptOuts(fixture)).toEqual([row]);
          });
          completeIntegrationCheck(evidence, KIND, 'authorization');
        },
      );
    },
  );

  test(
    'ログイン中の利用者が、他人の種類ごとの設定を読む・足す・消すことはできない',
    {
      meta: {
        ledger: {
          caseId: 'settings-push-kind-own-only',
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
          await withCreatorOptOut(fixture, 'WEB_PUSH', async (row) => {
            const optOuts = () =>
              fixture.actors.outsider.client.from('notification_opt_outs');
            expect(await optOuts().select('kind')).toMatchObject({
              data: [],
              error: null,
            });
            const inserted = await optOuts().insert({ ...row, kind: 'VIDEO' });
            expect(inserted.error?.code).toBe('42501');
            // 見えない行の削除は、エラーにならずに何も消さない
            const removed = await optOuts()
              .delete()
              .eq('user_id', row.user_id)
              .select('kind');
            expect(removed).toMatchObject({ data: [], error: null });
            expect(await readOptOuts(fixture)).toEqual([row]);

            // 正しい呼び出しで変わるのも、呼んだ本人の設定だけ
            await inBrowser(fixture, 'outsider', async () => {
              expect(
                await updatePushKind({ kind: row.kind, enabled: false }),
              ).toEqual(SAVED);
              expect(await readOptOuts(fixture)).toHaveLength(2);
              expect(
                await updatePushKind({ kind: row.kind, enabled: true }),
              ).toEqual(SAVED);
            });
            expect(await readOptOuts(fixture)).toEqual([row]);
          });
          completeIntegrationCheck(evidence, KIND, 'authorization');
        },
      );
    },
  );

  test(
    '決まっていない種類や値では保存できない',
    {
      meta: {
        ledger: {
          caseId: 'settings-push-kind-invalid',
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
          await inBrowser(fixture, 'creator-only', async () => {
            for (const input of [
              { kind: 'SESSION_INVITED', enabled: false },
              { kind: 'VIDEO', enabled: 'false' },
              { kind: 'VIDEO' },
            ])
              expect(
                // @ts-expect-error 画面を通さない呼び出しは、型に無い値も送れる
                await updatePushKind(input),
              ).toEqual({
                success: false,
                error: { message: '通知の設定を保存できませんでした' },
              });
          });
          expect(await readOptOuts(fixture)).toEqual([]);
          completeIntegrationCheck(evidence, KIND, 'validation');
        },
      );
    },
  );
});
