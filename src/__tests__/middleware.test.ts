import { getCloudflareContext } from '@opennextjs/cloudflare';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { config, middleware } from '../middleware';

import { updateSession } from '@/lib/supabase/middleware';

vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext: vi.fn() }));
vi.mock('@/lib/supabase/middleware', () => ({ updateSession: vi.fn() }));

const CLIENT_IP = '203.0.113.7';

const mockLimiter = (success: boolean) => {
  const limit = vi.fn(async () => ({ success }));
  vi.mocked(getCloudflareContext).mockReturnValue({
    env: { REQUEST_RATE_LIMITER: { limit } },
  } as unknown as ReturnType<typeof getCloudflareContext>);
  return limit;
};

const requestFrom = (path: string) =>
  new NextRequest(`https://example.test${path}`, {
    headers: { 'cf-connecting-ip': CLIENT_IP },
  });

describe('middleware の回数の制限', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(updateSession).mockResolvedValue(NextResponse.next());
  });

  it(
    'フィードバックの検索 API は、回数の上限に達した接続元に 429 を返し、先の処理に進まない',
    { meta: { commonEvidence: ['feedback-search-rate-limited'] } },
    async () => {
      const path = '/api/feedback/search?q=tag';
      expect(unstable_doesMiddlewareMatch({ config, url: path })).toBe(true);
      const limit = mockLimiter(false);

      const response = await middleware(requestFrom(path));

      expect(limit).toHaveBeenCalledExactlyOnceWith({ key: CLIENT_IP });
      expect(response.status).toBe(429);
      expect(updateSession).not.toHaveBeenCalled();
    },
  );

  it('上限の内なら、認証の更新に進む', async () => {
    mockLimiter(true);

    const response = await middleware(requestFrom('/api/feedback/search'));

    expect(response.status).toBe(200);
    expect(updateSession).toHaveBeenCalledOnce();
  });
});
