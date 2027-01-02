import { afterEach, describe, expect, it, vi } from 'vitest';

import { env, installFakeBotWorld } from '../../__tests__/fakeBotWorld';
import { log } from '../../__tests__/recordedLogger';
import { deliverNextPush } from '../deliver';

vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('../../__tests__/recordedLogger');
  return recordedLogger;
});
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

afterEach(() => {
  vi.unstubAllGlobals();
  log.mockClear();
});

describe('送る予定を1件取り出して送る', () => {
  it(
    '取り出しに失敗したら、どこにも送らずに原因をログに残す',
    { meta: { commonEvidence: ['bot-push-claim-failure'] } },
    async () => {
      const world = installFakeBotWorld({ tables: {} });
      world.intercept(() =>
        Response.json({ message: '取り出せない' }, { status: 500 }),
      );
      await deliverNextPush(env);
      expect(world.calls.map(({ path }) => path)).toEqual([
        'rpc/claim_push_delivery',
      ]);
      expect(log).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('取り出せない'),
      );
    },
  );

  it(
    '通知の中身を読めなければ、送らずに原因をログに残し、予定を1分後に戻す',
    { meta: { commonEvidence: ['bot-push-notice-read-failure'] } },
    async () => {
      const world = installFakeBotWorld({
        tables: { push_deliveries: [{ delivery_id: 'd1', claimed_at: 'now' }] },
      });
      world.intercept(({ path }) => {
        if (path === 'rpc/claim_push_delivery')
          return Response.json([{ delivery_id: 'd1', notification_id: 'n1' }]);
        return path === 'notifications'
          ? Response.json({ message: '読めない' }, { status: 500 })
          : null;
      });
      await deliverNextPush(env, new Date('2027-01-01T03:00:00Z'));
      expect(world.rows('push_deliveries')).toEqual([
        {
          delivery_id: 'd1',
          claimed_at: null,
          available_at: '2027-01-01T03:01:00.000Z',
        },
      ]);
      expect(log).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('読めない'),
      );
    },
  );

  it('リマインダーの中身の形が違えば、送らずにログに残す', async () => {
    const world = installFakeBotWorld({ tables: {} });
    world.intercept(({ path }) =>
      path === 'rpc/claim_push_delivery'
        ? Response.json([
            {
              delivery_id: 'd1',
              notification_id: null,
              payload: { title: '題だけ' },
            },
          ])
        : null,
    );
    await deliverNextPush(env);
    expect(world.calls.map(({ path }) => path)).toEqual([
      'rpc/claim_push_delivery',
    ]);
    expect(log).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('組み立てられませんでした'),
    );
  });
});
