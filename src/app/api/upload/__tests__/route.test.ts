import { hasRemoteMatch } from 'next/dist/shared/lib/match-remote-pattern';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '../route';

const { getUser, maybeSingle, put } = vi.hoisted(() => ({
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
  put: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: () => ({ select: () => ({ maybeSingle }) }),
  }),
}));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({ env: { SCENARIO_IMAGES: { put } } }),
}));

/** 各形式の先頭のバイト */
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
];
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];
const PUBLIC_URL = 'https://images.example.test';

const buildRequest = (
  file = new File([new Uint8Array(PNG)], 'cover.png', {
    type: 'image/png',
  }),
) => {
  const formData = new FormData();
  formData.append('file', file);
  return new NextRequest('http://localhost/api/upload', {
    method: 'POST',
    body: formData,
  });
};

describe('POST /api/upload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('R2_PUBLIC_URL', PUBLIC_URL);
    put.mockResolvedValue(undefined);
    maybeSingle.mockResolvedValue({ data: { user_id: 'user-1' }, error: null });
  });

  it('未ログインなら401を返し、R2に保存しない', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { __isAuthError: true, name: 'AuthSessionMissingError' },
    });

    const response = await POST(buildRequest());

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'ログインが必要です' });
    expect(put).not.toHaveBeenCalled();
  });

  it(
    '未登録なら403、利用者を確認できなければ503を返し、R2に保存しない',
    { meta: { criteria: ['auth.viewer.upload-unconfirmed'] } },
    async () => {
      const upload = async () => {
        const response = await POST(buildRequest());
        return [response.status, await response.json()];
      };
      const unavailable = [
        503,
        {
          error: '利用者を確認できませんでした。時間をおいて再度お試しください',
        },
      ];

      getUser.mockResolvedValue({
        data: { user: { id: 'user-1' } },
        error: null,
      });
      maybeSingle.mockResolvedValue({ data: null, error: null });
      expect(await upload()).toEqual([
        403,
        {
          error:
            'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
        },
      ]);
      maybeSingle.mockResolvedValue({ data: null, error: { message: 'db' } });
      expect(await upload()).toEqual(unavailable);
      getUser.mockResolvedValue({
        data: { user: null },
        error: new Error('fetch failed'),
      });
      expect(await upload()).toEqual(unavailable);
      expect(put).not.toHaveBeenCalled();
    },
  );

  it('ログイン済みならscenarios/配下に保存し、公開URLとキーを返す', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const response = await POST(buildRequest());

    expect(response.status).toBe(200);
    const body = (await response.json()) as { url: string; key: string };
    expect(body.key).toMatch(/^scenarios\/\d+-[0-9a-f-]{36}\.png$/);
    expect(body.url).toBe(`${PUBLIC_URL}/${body.key}`);
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith(body.key, expect.any(ArrayBuffer), {
      httpMetadata: { contentType: 'image/png' },
    });
  });

  it('保存先への保存に失敗したら、500と失敗の文言を返す', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    put.mockRejectedValue(new Error('R2 is unavailable'));

    const response = await POST(buildRequest());

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'サムネイル画像をアップロードできませんでした',
    });
  });

  it.each([
    ['既定の保存先', undefined],
    ['R2_PUBLIC_URL で変えた保存先', PUBLIC_URL],
  ])('%s の URL を、画面の画像の部品が受け付ける', async (_label, publicUrl) => {
    vi.resetModules();
    vi.stubEnv('R2_PUBLIC_URL', publicUrl);
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const { default: nextConfig } = await import('../../../../../next.config');

    const { url } = (await (await POST(buildRequest())).json()) as {
      url: string;
    };

    expect(
      hasRemoteMatch([], nextConfig.images?.remotePatterns ?? [], new URL(url)),
    ).toBe(true);
  });

  it('ファイルの代わりに文字列が送られたら、400を返して保存しない', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const body = new FormData();
    body.append('file', 'cover.png');

    const response = await POST(
      new NextRequest('http://localhost/api/upload', { method: 'POST', body }),
    );

    expect(response.status).toBe(400);
    expect(put).not.toHaveBeenCalled();
  });

  it(
    '中身が JPEG・PNG・WebP・GIF の、5MB以下のファイルだけを、中身の形式で保存する',
    { meta: { criteria: ['scenarios.new.validation.image-type'] } },
    async () => {
      getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      const upload = async (
        head: readonly number[],
        type: string,
        size: number,
      ) => {
        put.mockClear();
        const bytes = new Uint8Array(size);
        bytes.set(head);
        const response = await POST(
          buildRequest(new File([bytes], 'cover.txt', { type })),
        );
        return {
          status: response.status,
          saved: put.mock.calls.map(([key, , options]) => [
            String(key).split('.').pop(),
            options.httpMetadata.contentType,
          ]),
        };
      };
      const limit = 5 * 1024 * 1024;

      for (const [head, type, extension] of [
        [JPEG, 'image/jpeg', 'jpg'],
        [PNG, 'image/png', 'png'],
        [WEBP, 'image/webp', 'webp'],
        [GIF, 'image/gif', 'gif'],
      ] as const)
        expect(await upload(head, type, limit), type).toEqual({
          status: 200,
          saved: [[extension, type]],
        });
      // 申告と中身が違う画像は、中身の形式で保存する。
      expect(await upload(WEBP, 'image/png', 100)).toEqual({
        status: 200,
        saved: [['webp', 'image/webp']],
      });
      const text = [...new TextEncoder().encode('plain text')];
      for (const [head, type, size] of [
        [PNG, 'image/png', limit + 1],
        [text, 'image/png', 100],
        [text, 'text/plain', 100],
        [[], 'image/png', 0],
      ] as const)
        expect(await upload(head, type, size), `${type} ${size}`).toEqual({
          status: 400,
          saved: [],
        });
    },
  );
});
