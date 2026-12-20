import { getCloudflareContext } from '@opennextjs/cloudflare';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  limitRequest,
  REQUEST_RATE_LIMIT_PERIOD_SECONDS,
} from '../requestRateLimit';

vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext: vi.fn() }));

const CLIENT_IP = '203.0.113.7';

const createRequest = (headers: Record<string, string> = {}) =>
  new NextRequest('https://example.test/scenarios', { headers });

const useLimiter = (limit: RateLimit['limit']) => {
  const limiter = { limit: vi.fn(limit) };
  vi.mocked(getCloudflareContext).mockReturnValue({
    env: { REQUEST_RATE_LIMITER: limiter },
  } as unknown as ReturnType<typeof getCloudflareContext>);
  return limiter;
};

describe('limitRequest', () => {
  beforeEach(() => {
    vi.mocked(getCloudflareContext).mockReset();
  });

  it('同じ IP からの回数が上限を超えたら 429 を返し、待つ秒数を伝える', async () => {
    const limiter = useLimiter(async () => ({ success: false }));

    const response = await limitRequest(
      createRequest({ 'cf-connecting-ip': CLIENT_IP }),
    );

    expect(limiter.limit).toHaveBeenCalledWith({ key: CLIENT_IP });
    expect(response?.status).toBe(429);
    expect(response?.headers.get('Retry-After')).toBe(
      String(REQUEST_RATE_LIMIT_PERIOD_SECONDS),
    );
  });

  it('上限の内ならリクエストを通す', async () => {
    useLimiter(async () => ({ success: true }));

    const response = await limitRequest(
      createRequest({ 'cf-connecting-ip': CLIENT_IP }),
    );

    expect(response).toBeNull();
  });

  it('接続元の IP が分からない（Cloudflare の外で動いている）ときは、バインディングを取りに行かずに通す', async () => {
    const response = await limitRequest(createRequest());

    expect(getCloudflareContext).not.toHaveBeenCalled();
    expect(response).toBeNull();
  });

  it('レート制限の呼び出しが失敗しても、リクエストは止めずに通す', async () => {
    useLimiter(async () => {
      throw new Error('binding unavailable');
    });

    const response = await limitRequest(
      createRequest({ 'cf-connecting-ip': CLIENT_IP }),
    );

    expect(response).toBeNull();
  });
});
