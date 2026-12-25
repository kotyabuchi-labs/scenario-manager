import { AuthApiError, AuthSessionMissingError } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../[...key]/route';

import { err, ok } from '@/types/result';

const { getUser, isScreenshotKeyReferenced, getCloudflareContext, get } =
  vi.hoisted(() => ({
    getUser: vi.fn(),
    isScreenshotKeyReferenced: vi.fn(),
    getCloudflareContext: vi.fn(),
    get: vi.fn(),
  }));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: () => ({
      select: () => ({
        maybeSingle: async () => ({ data: { user_id: 'user-1' }, error: null }),
      }),
    }),
  }),
}));
vi.mock('@/app/(main)/feedback/adapter', () => ({ isScreenshotKeyReferenced }));
vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext }));

const KEY =
  'feedback-screenshots/1735689600000-123e4567-e89b-42d3-a456-426614174000.png';

const requestScreenshot = (key = KEY) =>
  GET(new Request(`http://localhost/api/feedback/screenshots/${key}`), {
    params: Promise.resolve({ key: key.split('/') }),
  });

describe('GET /api/feedback/screenshots/[...key]', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    isScreenshotKeyReferenced.mockResolvedValue(ok(true));
    getCloudflareContext.mockReturnValue({
      env: { FEEDBACK_SCREENSHOTS: { get } },
    });
  });

  it('未ログインなら401を返し、DBやR2にアクセスしない', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });

    const response = await requestScreenshot();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'ログインが必要です' });
    expect(isScreenshotKeyReferenced).not.toHaveBeenCalled();
    expect(getCloudflareContext).not.toHaveBeenCalled();
  });

  it(
    'ログインの期限が切れていれば401を返し、DBやR2にアクセスしない',
    { meta: { commonEvidence: ['feedback-screenshot-expired-session'] } },
    async () => {
      getUser.mockResolvedValue({
        data: { user: null },
        error: new AuthApiError('expired', 400, 'session_expired'),
      });

      const response = await requestScreenshot();

      expect(response.status).toBe(401);
      expect(isScreenshotKeyReferenced).not.toHaveBeenCalled();
      expect(getCloudflareContext).not.toHaveBeenCalled();
    },
  );

  it('スクリーンショット領域外のキーでは404を返し、DBやR2にアクセスしない', async () => {
    const response = await requestScreenshot(
      KEY.replace('feedback-screenshots/', 'scenarios/'),
    );

    expect(response.status).toBe(404);
    expect(isScreenshotKeyReferenced).not.toHaveBeenCalled();
    expect(getCloudflareContext).not.toHaveBeenCalled();
  });

  it('キーを参照するフィードバックが無ければ404を返し、R2にアクセスしない', async () => {
    isScreenshotKeyReferenced.mockResolvedValue(ok(false));

    const response = await requestScreenshot();

    expect(response.status).toBe(404);
    expect(isScreenshotKeyReferenced).toHaveBeenCalledExactlyOnceWith(KEY);
    expect(getCloudflareContext).not.toHaveBeenCalled();
  });

  it(
    '投稿からの参照を確かめられなければ503と決まった文言を返し、R2にアクセスしない',
    { meta: { commonEvidence: ['feedback-screenshot-reference-failure'] } },
    async () => {
      isScreenshotKeyReferenced.mockResolvedValue(
        err(new Error('relation feedbacks does not exist')),
      );

      const response = await requestScreenshot();

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: '画像を取得できませんでした。時間をおいて再度お試しください',
      });
      expect(getCloudflareContext).not.toHaveBeenCalled();
    },
  );

  it('参照があると保存したContent-Typeと画像本文を200で返す', async () => {
    const bytes = new Uint8Array([17, 29, 255]);
    get.mockResolvedValue({
      body: new Blob([bytes]).stream(),
      httpMetadata: { contentType: 'image/webp' },
    });

    const response = await requestScreenshot();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/webp');
    expect(response.headers.get('cache-control')).toBe('private, max-age=3600');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
    expect(isScreenshotKeyReferenced).toHaveBeenCalledExactlyOnceWith(KEY);
    expect(get).toHaveBeenCalledExactlyOnceWith(KEY);
    expect(isScreenshotKeyReferenced).toHaveBeenCalledBefore(get);
  });

  it.each([
    ['png', 'image/png'],
    ['jpg', 'image/jpeg'],
    ['webp', 'image/webp'],
  ])('保存したContent-Typeが無ければ拡張子.%sから決める', async (extension, contentType) => {
    get.mockResolvedValue({ body: new Blob(['image']).stream() });

    const response = await requestScreenshot(
      KEY.replace(/\.png$/, `.${extension}`),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe(contentType);
  });

  it(
    '参照先の画像がR2に無ければ404を返す',
    { meta: { commonEvidence: ['feedback-screenshot-object-missing'] } },
    async () => {
      get.mockResolvedValue(null);

      const response = await requestScreenshot();

      expect(response.status).toBe(404);
      expect(get).toHaveBeenCalledExactlyOnceWith(KEY);
    },
  );

  it(
    'R2で読み取りに失敗したら、エラーの中身を含まない500を返す',
    { meta: { commonEvidence: ['feedback-screenshot-storage-failure'] } },
    async () => {
      get.mockRejectedValue(new Error('R2への接続に失敗'));

      const response = await requestScreenshot();

      expect(response.status).toBe(500);
      expect(await response.text()).toBe('');
      expect(get).toHaveBeenCalledExactlyOnceWith(KEY);
    },
  );
});
