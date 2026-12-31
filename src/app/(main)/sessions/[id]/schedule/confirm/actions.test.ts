import { beforeEach, describe, expect, it, vi } from 'vitest';

import { confirmScheduleTimeBlocksAction } from './actions';

import { ok } from '@/types/result';

import type { ConfirmScheduleTimeBlocksValues } from './schema';

const dependencies = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  replaceConfirmedScheduleTimeBlocks: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({
  getCurrentUserId: dependencies.getCurrentUserId,
}));
vi.mock('./adapter', () => ({
  replaceConfirmedScheduleTimeBlocks:
    dependencies.replaceConfirmedScheduleTimeBlocks,
}));

const input: ConfirmScheduleTimeBlocksValues = {
  timeBlocks: [
    {
      startAt: '2026-11-15T09:00:00+09:00',
      endAt: '2026-11-15T11:00:00+09:00',
    },
  ],
  lastSavedAt: null,
};

describe('confirmScheduleTimeBlocksActionのエラー返却形', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dependencies.getCurrentUserId.mockResolvedValue(ok('user-id'));
  });

  it('保存adapterの内部エラーをUIへ渡さない', async () => {
    dependencies.replaceConfirmedScheduleTimeBlocks.mockResolvedValueOnce({
      success: false,
      error: new Error('RPC secret detail'),
    });

    await expect(
      confirmScheduleTimeBlocksAction('session-id', input),
    ).resolves.toEqual({
      success: false,
      error: {
        message: '日程を保存できませんでした。時間を置いて再試行してください',
      },
    });
  });

  it('予期しない例外の詳細をUIへ渡さない', async () => {
    dependencies.getCurrentUserId.mockRejectedValueOnce(
      new Error('SDK secret detail'),
    );

    await expect(
      confirmScheduleTimeBlocksAction('session-id', input),
    ).resolves.toEqual({
      success: false,
      error: {
        message: '日程を保存できませんでした。時間を置いて再試行してください',
      },
    });
  });
});
