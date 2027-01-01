import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SOURCE = readFileSync(
  path.resolve(import.meta.dirname, '../../public/sw.js'),
  'utf8',
);
const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const IPAD_APP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const MESSAGE = {
  title: '参加承認',
  body: '「深海卓」への参加が承認されました',
  path: '/notifications/1/open',
};

type Listener = (event: Record<string, unknown>) => void;
type Client = {
  visibilityState: 'visible' | 'hidden';
  /** ヘッダーの件数で知らせると答えるか */
  isReplying: boolean;
};

/** sw.js を動かし、push と通知の押下を送れるようにする */
const startWorker = ({
  userAgent = CHROME,
  clients = [],
}: {
  userAgent?: string;
  clients?: Client[];
} = {}) => {
  const listeners = new Map<string, Listener>();
  const showNotification = vi.fn(async () => {});
  const openWindow = vi.fn(async () => {});
  const posted = vi.fn();
  const scope = {
    addEventListener: (type: string, listener: Listener) =>
      listeners.set(type, listener),
    navigator: { userAgent },
    registration: { showNotification },
    clients: {
      openWindow,
      matchAll: async () =>
        clients.map(({ visibilityState, isReplying }) => ({
          visibilityState,
          postMessage: (message: unknown, [port]: [MessagePort]) => {
            posted(message);
            if (isReplying) port.postMessage('shown');
          },
        })),
    },
  };
  vm.runInNewContext(SOURCE, { self: scope, MessageChannel, setTimeout });
  /** イベントを送り、その処理が終わるまで待つ */
  const dispatch = async (type: string, event: Record<string, unknown>) => {
    let work: unknown;
    listeners.get(type)?.({
      ...event,
      waitUntil: (promise: unknown) => {
        work = promise;
      },
    });
    await work;
  };
  return {
    showNotification,
    openWindow,
    posted,
    push: (json: () => unknown) => dispatch('push', { data: { json } }),
    pushEmpty: () => dispatch('push', { data: null }),
    click: async () => {
      const close = vi.fn();
      await dispatch('notificationclick', {
        notification: { close, data: { path: MESSAGE.path } },
      });
      return close;
    },
  };
};

describe('プッシュ通知の受け取り（public/sw.js）', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('サイトを開いていなければ、ファビコンの絵で OS の通知を出す', async () => {
    const worker = startWorker();
    await worker.push(() => MESSAGE);
    expect(worker.showNotification).toHaveBeenCalledExactlyOnceWith(
      MESSAGE.title,
      expect.objectContaining({
        body: MESSAGE.body,
        icon: '/icons/icon-192.png',
        data: { path: MESSAGE.path },
      }),
    );
  });

  it('見ている画面が件数で知らせるなら、OS の通知を出さない', async () => {
    const worker = startWorker({
      clients: [{ visibilityState: 'visible', isReplying: true }],
    });
    await worker.push(() => MESSAGE);
    expect(worker.posted).toHaveBeenCalledOnce();
    expect(worker.showNotification).not.toHaveBeenCalled();
  });

  it('見えていない画面には知らせず、OS の通知を出す', async () => {
    const worker = startWorker({
      clients: [{ visibilityState: 'hidden', isReplying: true }],
    });
    await worker.push(() => MESSAGE);
    expect(worker.posted).not.toHaveBeenCalled();
    expect(worker.showNotification).toHaveBeenCalledOnce();
  });

  it('見ている画面が答えなければ、1秒待ってから OS の通知を出す', async () => {
    const worker = startWorker({
      clients: [{ visibilityState: 'visible', isReplying: false }],
    });
    const received = worker.push(() => MESSAGE);
    await vi.advanceTimersByTimeAsync(900);
    expect(worker.showNotification).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    await received;
    expect(worker.showNotification).toHaveBeenCalledOnce();
  });

  it.each([
    ['Mac の Safari', MAC_SAFARI],
    ['iPhone', IPHONE],
    ['ホーム画面に追加した iPad のアプリ', IPAD_APP],
  ])('%s では、見ている間も OS の通知を出し、件数も取り直させる', async (_name, userAgent) => {
    const worker = startWorker({
      userAgent,
      clients: [{ visibilityState: 'visible', isReplying: true }],
    });
    await worker.push(() => MESSAGE);
    expect(worker.posted).toHaveBeenCalledOnce();
    expect(worker.showNotification).toHaveBeenCalledOnce();
  });

  it('中身を読めなくても、決まった文で OS の通知を出す', async () => {
    const worker = startWorker();
    await worker.pushEmpty();
    await worker.push(() => {
      throw new SyntaxError('JSON ではない');
    });
    await worker.push(() => ({ title: '題だけ' }));
    expect(worker.showNotification.mock.calls).toEqual(
      Array.from({ length: 3 }, () => [
        'シナプレ管理くん',
        expect.objectContaining({
          body: '新しい通知があります。',
          data: { path: '/notifications' },
        }),
      ]),
    );
  });

  it('通知を押すと、通知を閉じて、その通知の先を新しく開く', async () => {
    const worker = startWorker();
    const close = await worker.click();
    expect(close).toHaveBeenCalledOnce();
    expect(worker.openWindow).toHaveBeenCalledExactlyOnceWith(MESSAGE.path);
  });
});
