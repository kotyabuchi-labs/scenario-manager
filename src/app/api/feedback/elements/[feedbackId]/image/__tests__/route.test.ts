import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { hasElementImage } from '@/app/(main)/feedback/adapter';
import { err, ok } from '@/types/result';

const { getUser, get } = vi.hoisted(() => ({ getUser: vi.fn(), get: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser } }),
}));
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
    getUser.mockResolvedValue({ data: { user: { id: 'auth-user' } } });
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

  it('未ログインには401を返し、投稿も保存先も見ない', async () => {
    getUser.mockResolvedValue({ data: { user: null } });

    expect((await request()).status).toBe(401);
    expect(hasElementImage).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });

  it('形の正しくないIDには、投稿も保存先も見ずに404を返す', async () => {
    expect((await request('../other')).status).toBe(404);
    expect(hasElementImage).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });

  it('読める画像が無ければ404を返し、保存先を見ない', async () => {
    vi.mocked(hasElementImage).mockResolvedValue(ok(false));

    expect((await request()).status).toBe(404);
    expect(get).not.toHaveBeenCalled();
  });

  it('保存先に画像が無ければ404を返す', async () => {
    get.mockResolvedValue(null);

    expect((await request()).status).toBe(404);
  });

  it('投稿か保存先を確かめられなければ500を返す', async () => {
    vi.mocked(hasElementImage).mockResolvedValueOnce(err(new Error('DB')));
    expect((await request()).status).toBe(500);

    get.mockRejectedValue(new Error('R2'));
    expect((await request()).status).toBe(500);
  });
});
