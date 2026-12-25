import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { hasElementImage } from '@/app/(main)/feedback/adapter';
import { err, ok } from '@/types/result';

import type * as CurrentUser from '@/lib/currentUser';

const { getCurrentUserId, get, logError } = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  get: vi.fn(),
  logError: vi.fn(),
}));
vi.mock('@/lib/currentUser', async (importOriginal) => ({
  ...(await importOriginal<typeof CurrentUser>()),
  getCurrentUserId,
}));
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: logError }) }));
vi.mock('@/app/(main)/feedback/adapter', () => ({ hasElementImage: vi.fn() }));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({ env: { FEEDBACK_SCREENSHOTS: { get } } }),
}));

const FEEDBACK_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

const request = (feedbackId = FEEDBACK_ID) =>
  GET(new Request('http://localhost/'), {
    params: Promise.resolve({ feedbackId }),
  });

const stored = (contentType?: string) => ({
  body: new Blob(['image']).stream(),
  httpMetadata: { contentType },
});

describe('GET /api/feedback/elements/[feedbackId]/image', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(ok('viewer'));
    vi.mocked(hasElementImage).mockResolvedValue(ok(true));
  });

  it('保存した画像を、キャッシュさせずに返す', async () => {
    get.mockResolvedValue(stored('image/webp'));

    const response = await request();

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('image');
    expect(response.headers.get('Content-Type')).toBe('image/webp');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(get).toHaveBeenCalledExactlyOnceWith(
      `feedback-elements/${FEEDBACK_ID}`,
    );
  });

  it.each([
    'text/html',
    undefined,
  ])('保存された形式が画像でない（%s）なら、画像として返さない', async (contentType) => {
    get.mockResolvedValue(stored(contentType));

    expect((await request()).headers.get('Content-Type')).toBe(
      'application/octet-stream',
    );
  });

  const expectRefused = async (
    reason: CurrentUser.CurrentUserFailure['reason'],
    status: number,
  ) => {
    getCurrentUserId.mockResolvedValue(err({ reason, message: '理由の文言' }));

    const response = await request();

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: '理由の文言' });
    expect(hasElementImage).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  };

  it(
    '未ログインの人には401を返し、投稿も保存先も見ない',
    { meta: { commonEvidence: ['feedback-element-image-signed-out'] } },
    () => expectRefused('unauthenticated', 401),
  );

  it(
    '初回の登録を終えていない人には403を返し、投稿も保存先も見ない',
    { meta: { commonEvidence: ['feedback-element-image-unregistered'] } },
    () => expectRefused('unregistered', 403),
  );

  it(
    '利用者を確認できないときは503を返し、投稿も保存先も見ない',
    { meta: { commonEvidence: ['feedback-element-image-unavailable'] } },
    () => expectRefused('unavailable', 503),
  );

  it(
    '形の正しくないIDには、投稿も保存先も見ずに400を返す',
    { meta: { commonEvidence: ['feedback-element-image-invalid-id'] } },
    async () => {
      expect((await request('../other')).status).toBe(400);
      expect(hasElementImage).not.toHaveBeenCalled();
      expect(get).not.toHaveBeenCalled();
    },
  );

  it(
    '読める画像が無ければ404を返し、保存先を見ない',
    { meta: { commonEvidence: ['feedback-element-image-none'] } },
    async () => {
      vi.mocked(hasElementImage).mockResolvedValue(ok(false));

      expect((await request()).status).toBe(404);
      expect(get).not.toHaveBeenCalled();
    },
  );

  it(
    '保存先に画像が無ければ404を返す',
    { meta: { commonEvidence: ['feedback-element-image-missing-object'] } },
    async () => {
      get.mockResolvedValue(null);

      expect((await request()).status).toBe(404);
    },
  );

  const expectLoadFailure = async () => {
    const response = await request();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: '画像を取得できませんでした。時間をおいて再度お試しください',
    });
  };

  it(
    '投稿を確かめられなければ503と決まった文言を返し、保存先を見ない',
    { meta: { commonEvidence: ['feedback-element-image-db-failure'] } },
    async () => {
      vi.mocked(hasElementImage).mockResolvedValue(err(new Error('DB')));

      await expectLoadFailure();
      expect(get).not.toHaveBeenCalled();
    },
  );

  it(
    '保存先が応答しなければ503と決まった文言を返し、投稿のIDと原因をログに残す',
    { meta: { commonEvidence: ['feedback-element-image-storage-failure'] } },
    async () => {
      const cause = new Error('R2');
      get.mockRejectedValue(cause);

      await expectLoadFailure();
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        FEEDBACK_ID,
        cause,
      );
    },
  );
});
