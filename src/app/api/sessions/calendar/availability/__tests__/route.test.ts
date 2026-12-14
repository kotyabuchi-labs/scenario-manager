import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { err, ok } from '@/types/result';

import type { CalendarAvailabilityData } from '@/app/(main)/sessions/interface';

const { getCalendarAvailability, getCurrentUserId } = vi.hoisted(() => ({
  getCalendarAvailability: vi.fn(),
  getCurrentUserId: vi.fn(),
}));
vi.mock('@/app/(main)/sessions/adapter', () => ({
  getCalendarAvailability,
  getCurrentUserId,
}));

const request = (query: string) =>
  new NextRequest(
    `http://localhost/api/sessions/calendar/availability${query}`,
  );

const monthQuery = '?year=2026&month=12';

describe('GET /api/sessions/calendar/availability', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue('viewer');
  });

  it('閲覧者と指定月で取得し、キャッシュを禁止して返す', async () => {
    const data = {
      blocks: [
        {
          gameSessionId: 'session',
          sessionName: '日程調整中の卓',
          startAt: '2026-12-05T22:00:00+09:00',
          endAt: '2026-12-06T02:00:00+09:00',
        },
      ],
    } satisfies CalendarAvailabilityData;
    getCalendarAvailability.mockResolvedValue(ok(data));

    const response = await GET(request(monthQuery));

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual(data);
    expect(getCalendarAvailability).toHaveBeenCalledExactlyOnceWith(
      'viewer',
      2026,
      12,
    );
  });

  it.each([
    '',
    '?year=1899&month=12',
    '?year=2026&month=13',
  ])('表示月の指定 %j が無効な場合は 400 を返す', async (query) => {
    expect((await GET(request(query))).status).toBe(400);
    expect(getCurrentUserId).not.toHaveBeenCalled();
    expect(getCalendarAvailability).not.toHaveBeenCalled();
  });

  it('未認証の場合は 401 を返す', async () => {
    getCurrentUserId.mockResolvedValue(null);

    expect((await GET(request(monthQuery))).status).toBe(401);
    expect(getCalendarAvailability).not.toHaveBeenCalled();
  });

  it('取得に失敗した場合は 500 を返す', async () => {
    getCalendarAvailability.mockResolvedValue(err(new Error('取得失敗')));

    const response = await GET(request(monthQuery));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: '取得失敗' });
  });
});
