import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { ok } from '@/types/result';

import type * as CurrentUser from '@/lib/currentUser';

const { getCurrentUserId, getNextUpcomingSession, getUpcomingSessions } =
  vi.hoisted(() => ({
    getCurrentUserId: vi.fn(),
    getNextUpcomingSession: vi.fn(),
    getUpcomingSessions: vi.fn(),
  }));
vi.mock('@/app/(main)/sessions/adapter', () => ({
  getNextUpcomingSession,
  getUpcomingSessions,
}));
vi.mock('@/lib/currentUser', async (importOriginal) => ({
  ...(await importOriginal<typeof CurrentUser>()),
  getCurrentUserId,
}));

const request = (query: string) =>
  new NextRequest(`http://localhost/api/sessions/upcoming${query}`);

describe('GET /api/sessions/upcoming', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(ok('viewer'));
  });

  afterEach(() => vi.useRealTimers());

  it.each([
    {
      gameSessionId: 'session',
      sessionName: '次のセッション',
      startsAt: '2026-12-01T19:00:00+09:00',
      today: '2026-12-01',
    },
    null,
  ])('JST の今日を基準に取得し、結果 %j を返す', async (next) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-30T15:00:00Z'));
    getNextUpcomingSession.mockResolvedValue(ok(next));

    const response = await GET(request('?mode=next'));

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual(next);
    expect(getNextUpcomingSession).toHaveBeenCalledExactlyOnceWith(
      'viewer',
      '2026-12-01',
    );
    expect(getUpcomingSessions).not.toHaveBeenCalled();
  });

  it('従来の一覧パラメータとレスポンスを維持する', async () => {
    const list = { sessions: [], totalCount: 0 };
    getUpcomingSessions.mockResolvedValue(ok(list));

    const response = await GET(
      request('?sort=created_desc&group=scheduled&limit=5&offset=10'),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(list);
    expect(getUpcomingSessions).toHaveBeenCalledExactlyOnceWith(
      'viewer',
      'created_desc',
      5,
      10,
      'scheduled',
    );
    expect(getNextUpcomingSession).not.toHaveBeenCalled();
  });

  it('不正な mode には 400 を返す', async () => {
    expect((await GET(request('?mode=unknown'))).status).toBe(400);
    expect(getCurrentUserId).not.toHaveBeenCalled();
  });
});
