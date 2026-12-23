import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { err, ok } from '@/types/result';

import type * as CurrentUser from '@/lib/currentUser';

const { getCurrentUserId, countUnread, listNotifications } = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  countUnread: vi.fn(),
  listNotifications: vi.fn(),
}));
vi.mock('@/app/(main)/notifications/adapter', () => ({
  countUnread,
  listNotifications,
}));
vi.mock('@/lib/currentUser', async (importOriginal) => ({
  ...(await importOriginal<typeof CurrentUser>()),
  getCurrentUserId,
}));

describe('GET /api/notifications/summary', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(ok('viewer'));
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

  it.each([
    ['未ログイン', 'unauthenticated', 401],
    ['初回の登録を終えていない人', 'unregistered', 403],
    ['利用者を確認できないとき', 'unavailable', 503],
  ])('%sは理由の文言と %s・%i を返し、通知を読まない', async (_, reason, status) => {
    getCurrentUserId.mockResolvedValue(err({ reason, message: '理由の文言' }));

    const response = await GET();

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: '理由の文言' });
    expect(countUnread).not.toHaveBeenCalled();
    expect(listNotifications).not.toHaveBeenCalled();
  });

  it.each([
    ['件数', () => countUnread.mockResolvedValue(err(new Error('db')))],
    ['一覧', () => listNotifications.mockResolvedValue(err(new Error('db')))],
  ])('%sの取得に失敗したら 503 を返す', async (_, fail) => {
    fail();

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: '通知を取得できませんでした',
    });
  });
});
