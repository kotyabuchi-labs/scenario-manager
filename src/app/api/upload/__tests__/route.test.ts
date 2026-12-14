import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '../route';

const { getUser, put } = vi.hoisted(() => ({
  getUser: vi.fn(),
  put: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser } }),
}));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({ env: { SCENARIO_IMAGES: { put } } }),
}));

const PUBLIC_URL = 'https://images.example.test';

const buildRequest = () => {
  const formData = new FormData();
  formData.append(
    'file',
    new File([new Uint8Array([1, 2, 3])], 'cover.png', { type: 'image/png' }),
  );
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
  });

  it('未ログインなら401を返し、R2に保存しない', async () => {
    getUser.mockResolvedValue({ data: { user: null } });

    const response = await POST(buildRequest());

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'ログインが必要です' });
    expect(put).not.toHaveBeenCalled();
  });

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
});
