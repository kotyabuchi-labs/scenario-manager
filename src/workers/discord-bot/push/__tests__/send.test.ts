import { afterEach, describe, expect, it, vi } from 'vitest';

import { env } from '../../__tests__/fakeBotWorld';
import { sendPush } from '../send';

import { createPushBrowser } from '@/__tests__/helpers/pushBrowser';
import { testVapidKeys } from '@/__tests__/helpers/vapidKeys';

vi.mock('@/lib/webPush/vapidPublicKey', async () => {
  const { testVapidKeys: keys } = await import('@/__tests__/helpers/vapidKeys');
  return { VAPID_PUBLIC_KEY: keys.publicKey };
});

const NOW = new Date('2027-01-01T03:00:00Z');
const ENDPOINT = 'https://push.example.test/send/browser-a';
const MESSAGE = {
  title: '参加承認',
  body: '「深海卓」への参加が承認されました',
  path: '/notifications/1/open',
};

/** 配信サービスの応答を決めて送り、受け取った要求と結果を返す */
const send = async (
  respond: () => Response,
  expiresAt = '2027-01-02T03:00:00Z',
) => {
  const browser = createPushBrowser();
  const receive = vi.fn(async (_url: string, _init: RequestInit) => respond());
  vi.stubGlobal('fetch', receive);
  const outcome = await sendPush(
    { ...env, VAPID_PRIVATE_KEY: testVapidKeys.privateKey },
    { endpoint: ENDPOINT, ...browser.keys, expires_at: expiresAt },
    MESSAGE,
    NOW,
  );
  const [url = '', init] = receive.mock.calls[0] ?? [];
  const request = new Request(url, init);
  return { browser, outcome, request, redirect: init?.redirect };
};

afterEach(() => vi.unstubAllGlobals());

const respondWith =
  (status: number, headers: Record<string, string> = {}) =>
  () =>
    new Response(null, { status, headers });

describe('プッシュ通知を1つのブラウザに送る', () => {
  it('ブラウザの鍵で読める形にし、急ぎで、期限までの長さを付けて送る', async () => {
    const { browser, outcome, request, redirect } = await send(
      respondWith(201),
      '2027-01-01T04:00:00.500Z',
    );
    expect(outcome).toEqual({ status: 'sent' });
    expect(request.url).toBe(ENDPOINT);
    expect(request.method).toBe('POST');
    expect(Object.fromEntries(request.headers)).toMatchObject({
      'content-encoding': 'aes128gcm',
      ttl: '3600',
      urgency: 'high',
    });
    expect(browser.decrypt(await request.bytes())).toEqual(MESSAGE);
    // 届け先の鍵を知っていても、ほかの場所へは送らせない
    expect(redirect).toBe('manual');
  });

  it('送り主として、サイトの URL と公開鍵を示す', async () => {
    const { request } = await send(respondWith(201));
    const [, token = '', key] =
      /^vapid t=([^,]+), k=(.+)$/u.exec(
        request.headers.get('Authorization') ?? '',
      ) ?? [];
    expect(key).toBe(testVapidKeys.publicKey);
    const claims = Buffer.from(token.split('.')[1] ?? '', 'base64url');
    expect(JSON.parse(claims.toString())).toMatchObject({
      aud: 'https://push.example.test',
      sub: env.APP_BASE_URL,
    });
  });

  it('期限が残り1秒に満たなくても、既定の60秒まで延ばさない', async () => {
    const { request } = await send(
      respondWith(201),
      '2027-01-01T03:00:00.400Z',
    );
    expect(request.headers.get('ttl')).toBe('1');
  });

  it.each([404, 410])('%i なら、届け先が無効になっている', async (status) => {
    const { outcome } = await send(respondWith(status));
    expect(outcome).toEqual({ status: 'gone' });
  });

  it.each([
    [429, {}, '2027-01-01T03:05:00.000Z'],
    [500, {}, '2027-01-01T03:05:00.000Z'],
    [503, { 'Retry-After': '120' }, '2027-01-01T03:02:00.000Z'],
    [429, { 'Retry-After': '86400' }, '2027-01-01T04:00:00.000Z'],
    [
      429,
      { 'Retry-After': 'Fri, 01 Jan 2027 03:01:00 GMT' },
      '2027-01-01T03:05:00.000Z',
    ],
  ])('%i（%o）なら、時間を空けて送り直せる', async (status, headers, at) => {
    const { outcome } = await send(respondWith(status, headers));
    expect(outcome).toEqual({ status: 'retry', retryAt: new Date(at) });
  });

  it.each([
    302, 400, 403, 413,
  ])('%i なら、送り直しても届かない', async (status) => {
    const { outcome } = await send(respondWith(status));
    expect(outcome).toEqual({ status: 'rejected', code: status });
  });

  it('通信が切れたら、届いたか分からないので例外のままにする', async () => {
    await expect(
      send(() => {
        throw new TypeError('通信断');
      }),
    ).rejects.toThrow('通信断');
  });

  it('秘密鍵が合わなければ、何も渡さずに、1時間後に送り直せる', async () => {
    const receive = vi.fn();
    vi.stubGlobal('fetch', receive);
    const outcome = await sendPush(
      { ...env, VAPID_PRIVATE_KEY: '貼り間違えた鍵' },
      {
        endpoint: ENDPOINT,
        ...createPushBrowser().keys,
        expires_at: '2027-01-02T03:00:00Z',
      },
      MESSAGE,
      NOW,
    );
    expect(outcome).toMatchObject({
      status: 'unencrypted',
      retryAt: new Date('2027-01-01T04:00:00Z'),
    });
    expect(receive).not.toHaveBeenCalled();
  });
});
