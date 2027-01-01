import { revalidatePath } from 'next/cache';
import { describe, expect, test } from 'vitest';

import { disablePush, enablePush } from '../pushActions';
import { getSettingsViewModel } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const ENABLE = 'action:src/app/(main)/settings/pushActions.ts#enablePush';
const DISABLE = 'action:src/app/(main)/settings/pushActions.ts#disablePush';

const SAVE_RPC = 'rpc:save_push_subscription';
const DELETE_RPC = 'rpc:delete_push_subscription';
const HAS_RPC = 'rpc:has_push_subscription';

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

/** 作成者の届け先が1つある状態で操作する。残った行は fixture が利用者と一緒に消す。 */
const addCreatorSubscription = async (fixture: Fixture) => {
  const { data, error } = await subscriptions()
    .insert(rowOf(fixture, 'creator-only', 'mine'))
    .select('subscription_id')
    .single();
  if (error !== null) throw error;
  return data.subscription_id;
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
        async (fixture, evidence) => {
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
              expect(await enablePush(browserOf(fixture, 'a'))).toEqual(SAVED);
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
        },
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
        async (fixture, evidence) => {
          const id = await addCreatorSubscription(fixture);
          const before = await readSubscriptions(fixture);
          const { client } = fixture.actors.anonymous;
          const denied = {
            success: false,
            error: { reason: 'unauthenticated', message: 'ログインが必要です' },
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
          ])
            expect(error?.code).toBe('42501');

          expect(await readSubscriptions(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, ENABLE, 'authorization');
          completeIntegrationCheck(evidence, DISABLE, 'authorization');
          for (const rpc of [SAVE_RPC, DELETE_RPC, HAS_RPC])
            completeIntegrationCheck(evidence, rpc, 'authorization');
        },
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
        async (fixture, evidence) => {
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
          completeIntegrationCheck(evidence, HAS_RPC, 'authorization');
        },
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
        async (fixture, evidence) => {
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
        },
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
