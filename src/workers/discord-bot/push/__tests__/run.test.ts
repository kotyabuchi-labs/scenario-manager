import { afterEach, describe, expect, it, vi } from 'vitest';

import { env, installFakeBotWorld } from '../../__tests__/fakeBotWorld';
import { log } from '../../__tests__/recordedLogger';
import { runPushDeliveries } from '../run';

vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('../../__tests__/recordedLogger');
  return recordedLogger;
});
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

/** 送る予定が pending 件ある DB */
const install = (pending: number | 'error') => {
  const world = installFakeBotWorld({ tables: {} });
  world.intercept(() =>
    pending === 'error'
      ? Response.json({ message: '取得できない' }, { status: 500 })
      : Response.json(pending),
  );
  return world;
};

afterEach(() => {
  vi.unstubAllGlobals();
  log.mockClear();
});

describe('送る予定の数だけ、別の実行に送らせる', () => {
  it('予定の数だけ呼び、使ったサブリクエストの数を返す', async () => {
    install(3);
    const deliverNext = vi.fn(async () => {});
    expect(await runPushDeliveries(env, deliverNext)).toBe(4);
    expect(deliverNext).toHaveBeenCalledTimes(3);
  });

  it('多いときは1回に20件までにする', async () => {
    install(21);
    const deliverNext = vi.fn(async () => {});
    expect(await runPushDeliveries(env, deliverNext)).toBe(21);
    expect(deliverNext).toHaveBeenCalledTimes(20);
  });

  it('同時に送るのは5件までにする', async () => {
    install(12);
    let sending = 0;
    let most = 0;
    await runPushDeliveries(env, async () => {
      sending += 1;
      most = Math.max(most, sending);
      await Promise.resolve();
      sending -= 1;
    });
    expect(most).toBe(5);
  });

  it('1件が例外で終わっても、ほかの件を送る', async () => {
    install(3);
    const deliverNext = vi
      .fn(async () => {})
      .mockRejectedValueOnce(new Error('通信断'));
    await runPushDeliveries(env, deliverNext);
    expect(deliverNext).toHaveBeenCalledTimes(3);
    expect(log).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('通信断'),
    );
  });

  it('鍵が登録されていなければ、予定を取り出さずに残す', async () => {
    const world = install(3);
    const deliverNext = vi.fn(async () => {});
    await runPushDeliveries({ ...env, VAPID_PRIVATE_KEY: '' }, deliverNext);
    expect(deliverNext).not.toHaveBeenCalled();
    expect(world.calls).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
  });

  it(
    '予定の数を読めなければ、何も送らずに原因をログに残す',
    { meta: { commonEvidence: ['bot-push-count-failure'] } },
    async () => {
      install('error');
      const deliverNext = vi.fn(async () => {});
      expect(await runPushDeliveries(env, deliverNext)).toBe(1);
      expect(deliverNext).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('取得できない'),
      );
    },
  );
});
