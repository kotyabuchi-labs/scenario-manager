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

const SCREENSHOT_PATH =
  '/api/feedback/screenshots/feedback/00000000-0000-4000-8000-000000000001';
const ELEMENT_IMAGE_PATH =
  '/api/feedback/elements/01KFVSER000000000000000001/image';
const AVATAR_PATH = `/api/avatars/01KFVSER000000000000000001/${'a'.repeat(32)}`;

const expectLimited = async (path: string) => {
  expect(unstable_doesMiddlewareMatch({ config, url: path })).toBe(true);
  const limit = mockLimiter(false);

  const response = await middleware(requestFrom(path));

  expect(limit).toHaveBeenCalledExactlyOnceWith({ key: CLIENT_IP });
  expect(response.status).toBe(429);
  expect(updateSession).not.toHaveBeenCalled();
};

describe('middleware の回数の制限', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(updateSession).mockResolvedValue(NextResponse.next());
  });

  it(
    'フィードバックの検索 API は、回数の上限に達した接続元に 429 を返し、先の処理に進まない',
    { meta: { commonEvidence: ['feedback-search-rate-limited'] } },
    async () => {
      await expectLimited('/api/feedback/search?q=tag');
    },
  );

  it(
    '添付画像の配信 API は、回数の上限に達した接続元に 429 を返し、先の処理に進まない',
    { meta: { commonEvidence: ['feedback-screenshot-rate-limited'] } },
    async () => {
      for (const extension of ['png', 'jpg', 'webp']) {
        await expectLimited(`${SCREENSHOT_PATH}.${extension}`);
      }
    },
  );

  it(
    '選んだ要素の画像の API は、回数の上限に達した接続元に 429 を返し、先の処理に進まない',
    { meta: { commonEvidence: ['feedback-element-image-rate-limited'] } },
    async () => {
      await expectLimited(ELEMENT_IMAGE_PATH);
    },
  );

  it(
    'アイコンの配信 API は、回数の上限に達した接続元に 429 を返し、先の処理に進まない',
    { meta: { commonEvidence: ['avatar-rate-limited'] } },
    async () => {
      for (const extension of ['png', 'jpg', 'webp', 'gif']) {
        await expectLimited(`${AVATAR_PATH}.${extension}`);
      }
    },
  );

  it(
    'シナリオのレビューの API は、回数の上限に達した接続元に 429 を返し、先の処理に進まない',
    { meta: { commonEvidence: ['scenario-reviews-rate-limited'] } },
    async () => {
      await expectLimited('/api/scenarios/01KFVSER000000000000000001/reviews');
    },
  );

  it('画像の拡張子で終わる URL も、画面と同じように回数を数える', async () => {
    await expectLimited('/feedback/example.png');
  });

  it('アイコンは、上限の内なら認証を更新せずに返す', async () => {
    // 誰にでも同じ応答を長く使い回させるので、Cookie を付けない。
    mockLimiter(true);

    const response = await middleware(requestFrom(`${AVATAR_PATH}.png`));

    expect(response.status).toBe(200);
    expect(updateSession).not.toHaveBeenCalled();
  });

  it('上限の内なら、認証の更新に進む', async () => {
    mockLimiter(true);

    const response = await middleware(requestFrom('/api/feedback/search'));

    expect(response.status).toBe(200);
    expect(updateSession).toHaveBeenCalledOnce();
  });
});
