import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { disablePush, enablePush, updatePushKind } from '../pushActions';
import { hasPushSubscription } from '../pushAdapter';

import { getCurrentUserId } from '@/lib/currentUser';
import { createDbClient } from '@/lib/supabase/server';
import { readPushSubscriptionId } from '@/lib/webPush/subscriptionCookie';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { logError, logWarn, cookieJar } = vi.hoisted(() => ({
  logError: vi.fn(),
  logWarn: vi.fn(),
  cookieJar: new Map<string, string>(),
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [...cookieJar].map(([name, value]) => ({ name, value })),
    // Next は、消した Cookie も同じリクエストの間は空の値で返す
    set: (name: string, value: string) => cookieJar.set(name, value),
  }),
}));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('@/lib/logger', () => {
  const write =
    (log: typeof logError) =>
    (text: readonly string[], ...values: unknown[]) =>
      log(String.raw({ raw: text }, ...values));
  return {
    getAppLogger: () => ({ error: write(logError), warn: write(logWarn) }),
  };
});

const CAUSE = 'connection to 10.0.0.5 failed';
const COOKIE = 'push-subscription';
const INPUT = {
  endpoint: 'https://push.example.test/browser',
  keys: { p256dh: 'BPublicKey', auth: 'authSecret' },
};

/** 呼ばれた関数の名前を記録し、関数ごとに決まった応答を返す DB につなぐ。 */
const connect = (
  respond: (rpc: string, body: unknown) => Response | Promise<Response>,
) => {
  const calls: [rpc: string, body: unknown][] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input, init) => {
          const rpc = String(input).split('/').at(-1) ?? '';
          const body: unknown = isNil(init?.body)
            ? null
            : JSON.parse(String(init.body));
          calls.push([rpc, body]);
          return respond(rpc, body);
        },
      },
    }),
  );
  return calls;
};

const fail = () => Response.json({ message: CAUSE }, { status: 500 });

beforeEach(() => {
  vi.clearAllMocks();
  cookieJar.clear();
  vi.mocked(getCurrentUserId).mockResolvedValue(
    ok('01J00000000000000000000009'),
  );
});

describe('プッシュ通知のオン・オフの保存', () => {
  it(
    '利用者を確認できなければ、保存せずにその理由を返す',
    {
      meta: {
        commonEvidence: [
          'settings-push-enable-viewer',
          'settings-push-disable-viewer',
        ],
      },
    },
    async () => {
      cookieJar.set(COOKIE, 'current');
      const calls = connect(() => Response.json(null));
      for (const reason of [
        'unauthenticated',
        'unregistered',
        'unavailable',
      ] as const) {
        const failure = err({ reason, message: `理由 ${reason}` });
        vi.mocked(getCurrentUserId).mockResolvedValue(failure);

        expect(await enablePush(INPUT)).toEqual(failure);
        expect(await disablePush()).toEqual(failure);
      }
      expect(calls).toEqual([]);
      expect(cookieJar.get(COOKIE)).toBe('current');
    },
  );

  it(
    '書き込めなければ、原因をログにだけ残し、決まった文言を返して、覚えている届け先を変えない',
    {
      meta: {
        commonEvidence: [
          'settings-push-enable-write-failure',
          'save-push-subscription-rpc-failure',
          'delete-push-subscription-rpc-failure',
          'settings-push-disable-write-failure',
        ],
      },
    },
    async () => {
      cookieJar.set(COOKIE, 'current');
      connect(fail);

      expect(await enablePush(INPUT)).toEqual(
        err({ message: 'プッシュ通知をオンにできませんでした' }),
      );
      expect(await disablePush()).toEqual(
        err({ message: 'プッシュ通知をオフにできませんでした' }),
      );
      expect(logError.mock.calls).toEqual([
        [`プッシュ通知の届け先を保存できませんでした: Error: ${CAUSE}`],
        [`プッシュ通知の届け先を消せませんでした: Error: ${CAUSE}`],
      ]);
      expect(cookieJar.get(COOKIE)).toBe('current');
    },
  );

  it(
    '新しい届け先を保存したあと、このブラウザの前の届け先を消せなくても、オンにできたと返す',
    { meta: { commonEvidence: ['settings-push-replace-failure'] } },
    async () => {
      cookieJar.set(COOKIE, 'previous');
      const calls = connect((rpc) =>
        rpc === 'save_push_subscription' ? Response.json('next') : fail(),
      );

      expect(await enablePush(INPUT)).toEqual(ok(undefined));

      expect(calls).toEqual([
        [
          'save_push_subscription',
          {
            p_endpoint: INPUT.endpoint,
            p_p256dh: INPUT.keys.p256dh,
            p_auth: INPUT.keys.auth,
          },
        ],
        ['delete_push_subscription', { p_subscription_id: 'previous' }],
      ]);
      expect(cookieJar.get(COOKIE)).toBe('next');
      expect(logWarn).toHaveBeenCalledExactlyOnceWith(
        `プッシュ通知の前の届け先を消せませんでした: Error: ${CAUSE}`,
      );
    },
  );

  it('オフにすると届け先を消して忘れ、もう一度オフにしても成功を返す', async () => {
    cookieJar.set(COOKIE, 'current');
    const calls = connect(() => new Response(null, { status: 204 }));

    expect(await disablePush()).toEqual(ok(undefined));
    expect(await disablePush()).toEqual(ok(undefined));

    expect(calls).toEqual([
      ['delete_push_subscription', { p_subscription_id: 'current' }],
    ]);
    expect(await readPushSubscriptionId()).toBeNull();
  });
});

describe('種類の設定の保存の失敗', () => {
  const saveKind = (enabled: boolean) =>
    updatePushKind({ kind: 'VIDEO', enabled });

  it(
    '利用者を確認できなければ、保存せずにその理由を返す',
    { meta: { commonEvidence: ['settings-push-kind-viewer'] } },
    async () => {
      const calls = connect(() => Response.json(null));
      for (const reason of [
        'unauthenticated',
        'unregistered',
        'unavailable',
      ] as const) {
        const failure = err({ reason, message: `理由 ${reason}` });
        vi.mocked(getCurrentUserId).mockResolvedValue(failure);

        expect(await saveKind(true)).toEqual(failure);
        expect(await saveKind(false)).toEqual(failure);
      }
      expect(calls).toEqual([]);
    },
  );

  it(
    '書き込めなければ、原因をログにだけ残し、決まった文言を返す',
    { meta: { commonEvidence: ['settings-push-kind-write-failure'] } },
    async () => {
      const calls = connect(fail);

      for (const enabled of [false, true]) {
        logError.mockClear();
        expect(await saveKind(enabled)).toEqual(
          err({ message: '通知の設定を保存できませんでした' }),
        );
        expect(logError).toHaveBeenCalledExactlyOnceWith(
          `プッシュ通知の種類の設定を保存できませんでした: Error: ${CAUSE}`,
        );
      }
      expect(calls).toHaveLength(2);
    },
  );
});

describe('このブラウザが本人の届け先かの確認', () => {
  it(
    '確認できなければ、届け先でないとせず、原因をログにだけ残して決まった文言の失敗を返す',
    { meta: { commonEvidence: ['has-push-subscription-rpc-failure'] } },
    async () => {
      connect(fail);

      expect(await hasPushSubscription('current')).toEqual(
        err(new Error('プッシュ通知の届け先を確認できませんでした')),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        `プッシュ通知の届け先を確認できませんでした: Error: ${CAUSE}`,
      );
    },
  );
});
