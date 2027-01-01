import { afterEach, describe, expect, it, vi } from 'vitest';

import worker from '../index';
import { CHANNEL_MAINTENANCE_CRON, EVERY_MINUTE_CRON } from '../schedules';
import { env, installFakeBotWorld } from './fakeBotWorld';
import { log } from './recordedLogger';

const runCleaner = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  exports: { FeedbackImageCleaner: { run: runCleaner } },
  WorkerEntrypoint: class {},
}));
vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('./recordedLogger');
  return recordedLogger;
});
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

const runCronAt = async (cron: string, time: string) => {
  installFakeBotWorld({ tables: {} });
  await worker.scheduled(
    { cron, scheduledTime: Date.parse(time), noRetry: () => {} },
    env,
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('フィードバックの画像の確認を、1日1回だけ動かす', () => {
  it('チャンネルの定期処理の1日分の回のうち、日本時間の4時5分の回だけで動かす', async () => {
    for (let hour = 0; hour < 24; hour += 1) {
      for (const minute of ['05', '15', '25', '35', '45', '55']) {
        await runCronAt(
          CHANNEL_MAINTENANCE_CRON,
          `2027-01-10T${String(hour).padStart(2, '0')}:${minute}:00+09:00`,
        );
        const isDaily = hour === 4 && minute === '05';
        expect(runCleaner).toHaveBeenCalledTimes(isDaily ? 1 : 0);
        runCleaner.mockClear();
      }
    }
  });

  it('同じ時刻でも、1分ごとの処理では動かさない', async () => {
    await runCronAt(EVERY_MINUTE_CRON, '2027-01-10T04:05:00+09:00');
    expect(runCleaner).not.toHaveBeenCalled();
  });

  it('確認が例外で終わったら、原因をログに残す', async () => {
    runCleaner.mockRejectedValueOnce(new Error('通信断'));
    await runCronAt(CHANNEL_MAINTENANCE_CRON, '2027-01-10T04:05:00+09:00');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('通信断'));
  });
});
