import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { ok } from '@/types/result';

import type { HistoryOverview } from '@/app/(main)/sessions/interface';
import type * as CurrentUser from '@/lib/currentUser';

const { getCurrentUserId, getHistoryOverview } = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  getHistoryOverview: vi.fn(),
}));
vi.mock('@/app/(main)/sessions/adapter', () => ({
  getHistoryOverview,
}));
vi.mock('@/lib/currentUser', async (importOriginal) => ({
  ...(await importOriginal<typeof CurrentUser>()),
  getCurrentUserId,
}));

describe('GET /api/sessions/history/overview', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(ok('viewer'));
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
});
