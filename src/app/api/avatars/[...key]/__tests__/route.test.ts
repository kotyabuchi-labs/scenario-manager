import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { err, ok } from '@/types/result';

const { getAvatar } = vi.hoisted(() => ({ getAvatar: vi.fn() }));
vi.mock('@/lib/storage/discordAvatar', () => ({ getAvatar }));

const USER_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const HASH = 'a'.repeat(32);

const request = (key: string[]) =>
  GET(new Request('http://localhost/api/avatars'), {
    params: Promise.resolve({ key }),
  });

describe('GET /api/avatars/[...key]', () => {
  beforeEach(() => vi.resetAllMocks());

  it('写したアイコンを、形式と長いキャッシュ指定を付けて返す', async () => {
    getAvatar.mockResolvedValue(
      ok({
        body: new Blob(['png']).stream(),
        httpMetadata: { contentType: 'image/png' },
      }),
    );

    const response = await request([USER_ID, `${HASH}.png`]);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(await response.text()).toBe('png');
    expect(getAvatar).toHaveBeenCalledExactlyOnceWith(
      `avatars/${USER_ID}/${HASH}.png`,
    );
  });

  it('保存時の形式が無ければ octet-stream で返す', async () => {
    getAvatar.mockResolvedValue(
      ok({ body: new Blob(['x']).stream(), httpMetadata: undefined }),
    );

    const response = await request([USER_ID, `${HASH}.webp`]);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe(
      'application/octet-stream',
    );
  });

  it('形式に合わないキーはストレージを見ずに 404 を返す', async () => {
    const response = await request([USER_ID, 'not-a-hash.png']);

    expect(response.status).toBe(404);
    expect(getAvatar).not.toHaveBeenCalled();
  });

  it('ストレージに無ければ 404、取得に失敗すれば 500 を返す', async () => {
    getAvatar.mockResolvedValueOnce(ok(null));
    expect((await request([USER_ID, `${HASH}.png`])).status).toBe(404);

    getAvatar.mockResolvedValueOnce(err(new Error('ストレージの障害')));
    expect((await request([USER_ID, `${HASH}.png`])).status).toBe(500);
  });
});
