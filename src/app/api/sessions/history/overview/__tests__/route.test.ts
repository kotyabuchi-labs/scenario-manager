import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { err, ok } from '@/types/result';

import type { HistoryOverview } from '@/app/(main)/sessions/interface';

const { getCurrentUserId, getHistoryOverview } = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  getHistoryOverview: vi.fn(),
}));
vi.mock('@/app/(main)/sessions/adapter', () => ({
  getCurrentUserId,
  getHistoryOverview,
}));

describe('GET /api/sessions/history/overview', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue('viewer');
  });

  afterEach(() => vi.useRealTimers());

  it('日本時間の今日を基準に集計し、キャッシュを無効にして結果を返す', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T15:00:00Z'));
    const overview: HistoryOverview = {
      year: 2027,
      summary: {
        sessionCount: 1,
        keeperCount: 0,
        playMinutes: 90,
        companionCount: 2,
      },
      facets: {
        roles: { keeper: 0, player: 1, spectator: 0 },
        statuses: { completed: 1, cancelled: 0 },
        systems: [{ systemId: 'system', name: 'テストシステム', count: 1 }],
      },
    };
    getHistoryOverview.mockResolvedValue(ok(overview));

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual(overview);
    expect(getHistoryOverview).toHaveBeenCalledExactlyOnceWith(
      'viewer',
      '2027-01-01',
    );
  });

  it('未認証の場合は 401 を返す', async () => {
    getCurrentUserId.mockResolvedValue(null);

    expect((await GET()).status).toBe(401);
    expect(getHistoryOverview).not.toHaveBeenCalled();
  });

  it('取得に失敗した場合は 500 を返す', async () => {
    const error = new Error('取得失敗');
    getHistoryOverview.mockResolvedValue(err(error));

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: error.message });
  });
});
