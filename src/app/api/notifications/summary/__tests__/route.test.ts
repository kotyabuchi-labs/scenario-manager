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

  const expectRefused = async (
    reason: CurrentUser.CurrentUserFailure['reason'],
    status: number,
  ) => {
    getCurrentUserId.mockResolvedValue(err({ reason, message: '理由の文言' }));

    const response = await GET();

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: '理由の文言' });
    expect(countUnread).not.toHaveBeenCalled();
    expect(listNotifications).not.toHaveBeenCalled();
  };

  it(
    '未ログインの人には理由の文言と 401 を返し、通知を読まない',
    { meta: { commonEvidence: ['notifications-summary-signed-out'] } },
    () => expectRefused('unauthenticated', 401),
  );

  it(
    '初回の登録を終えていない人には理由の文言と 403 を返し、通知を読まない',
    { meta: { commonEvidence: ['notifications-summary-unregistered'] } },
    () => expectRefused('unregistered', 403),
  );

  it(
    '利用者を確認できないときは理由の文言と 503 を返し、通知を読まない',
    { meta: { commonEvidence: ['notifications-summary-unavailable'] } },
    () => expectRefused('unavailable', 503),
  );

  it(
    '件数か一覧の取得に失敗したら 503 を返す',
    { meta: { commonEvidence: ['notifications-summary-load-failure'] } },
    async () => {
      for (const [name, load] of [
        ['件数', countUnread],
        ['一覧', listNotifications],
      ] as const) {
        load.mockResolvedValueOnce(err(new Error('db')));

        const response = await GET();

        expect(response.status, name).toBe(503);
        expect(await response.json(), name).toEqual({
          error: '通知を取得できませんでした',
        });
      }
    },
  );
});
