import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { err, ok } from '@/types/result';

const { getCurrentUserId, countUnread, listNotifications } = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  countUnread: vi.fn(),
  listNotifications: vi.fn(),
}));
vi.mock('@/app/(main)/notifications/adapter', () => ({
  countUnread,
  listNotifications,
}));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId }));

describe('GET /api/notifications/summary', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue('viewer');
    countUnread.mockResolvedValue(ok(3));
    listNotifications.mockResolvedValue(ok([]));
  });

  it('未読の件数と、新しい5件だけを頼んだ通知を、キャッシュさせずに返す', async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ unreadCount: 3, latest: [] });
    expect(countUnread).toHaveBeenCalledExactlyOnceWith('viewer');
    expect(listNotifications).toHaveBeenCalledExactlyOnceWith('viewer', 5);
  });

  it('未ログインなら 401 を返し、通知を読まない', async () => {
    getCurrentUserId.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(countUnread).not.toHaveBeenCalled();
    expect(listNotifications).not.toHaveBeenCalled();
  });

  it.each([
    ['件数', () => countUnread.mockResolvedValue(err(new Error('db')))],
    ['一覧', () => listNotifications.mockResolvedValue(err(new Error('db')))],
  ])('%sの取得に失敗したら 500 を返す', async (_, fail) => {
    fail();

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: '通知を取得できませんでした',
    });
  });
});
