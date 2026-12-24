import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { err, ok } from '@/types/result';

const { getCurrentUserId, getScreenshot, isScreenshotKeyReferenced } =
  vi.hoisted(() => ({
    getCurrentUserId: vi.fn(),
    getScreenshot: vi.fn(),
    isScreenshotKeyReferenced: vi.fn(),
  }));
vi.mock('@/lib/currentUser', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/currentUser')>()),
  getCurrentUserId,
}));
vi.mock('@/app/(main)/feedback/adapter', () => ({
  isScreenshotKeyReferenced,
}));
vi.mock('@/lib/storage/feedbackScreenshots', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/lib/storage/feedbackScreenshots')
  >()),
  getScreenshot,
}));

const FILE = `1700000000000-${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}`;

const request = (key: string[]) =>
  GET(new Request('http://localhost/api/feedback/screenshots'), {
    params: Promise.resolve({ key }),
  });

describe('GET /api/feedback/screenshots/[...key]', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(ok('user-1'));
    isScreenshotKeyReferenced.mockResolvedValue(ok(true));
  });

  it('参照されている画像を、短い非公開のキャッシュ指定を付けて返す', async () => {
    getScreenshot.mockResolvedValue(
      ok({
        body: new Blob(['webp']).stream(),
        httpMetadata: { contentType: 'image/webp' },
      }),
    );

    const response = await request(['feedback-screenshots', `${FILE}.webp`]);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/webp');
    expect(response.headers.get('Cache-Control')).toBe('private, max-age=3600');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(await response.text()).toBe('webp');
    expect(isScreenshotKeyReferenced).toHaveBeenCalledExactlyOnceWith(
      `feedback-screenshots/${FILE}.webp`,
    );
  });

  it('保存時の形式が無ければ拡張子から形式を決める', async () => {
    getScreenshot.mockResolvedValue(
      ok({ body: new Blob(['jpg']).stream(), httpMetadata: undefined }),
    );

    const response = await request(['feedback-screenshots', `${FILE}.jpg`]);

    expect(response.headers.get('Content-Type')).toBe('image/jpeg');
  });

  it('未ログインには 401 を返し、キーもストレージも見ない', async () => {
    getCurrentUserId.mockResolvedValue(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );

    const response = await request(['feedback-screenshots', `${FILE}.png`]);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'ログインが必要です' });
    expect(isScreenshotKeyReferenced).not.toHaveBeenCalled();
    expect(getScreenshot).not.toHaveBeenCalled();
  });

  it('形式違いと参照の無いキーはストレージを見ずに 404 を返す', async () => {
    expect((await request(['other', `${FILE}.png`])).status).toBe(404);
    expect(isScreenshotKeyReferenced).not.toHaveBeenCalled();

    isScreenshotKeyReferenced.mockResolvedValue(ok(false));
    expect(
      (await request(['feedback-screenshots', `${FILE}.png`])).status,
    ).toBe(404);
    expect(getScreenshot).not.toHaveBeenCalled();
  });

  it('ストレージに無ければ 404、取得に失敗すれば 500 を返す', async () => {
    getScreenshot.mockResolvedValueOnce(ok(null));
    expect(
      (await request(['feedback-screenshots', `${FILE}.png`])).status,
    ).toBe(404);

    getScreenshot.mockResolvedValueOnce(err(new Error('ストレージの障害')));
    expect(
      (await request(['feedback-screenshots', `${FILE}.png`])).status,
    ).toBe(500);
  });
});
