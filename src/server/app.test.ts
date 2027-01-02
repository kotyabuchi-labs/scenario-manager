import { afterEach, describe, expect, it, vi } from 'vitest';

import { app } from './app';

import { logout } from '@/app/(auth)/logout/actions';
import { err, ok } from '@/types/result';

vi.mock('@/app/(auth)/logout/actions');

const ORIGIN = 'https://app.example.com';
const send = (path: string, init: RequestInit = {}) =>
  app.request(path, {
    method: 'POST',
    ...init,
    headers: { host: 'app.example.com', origin: ORIGIN, ...init.headers },
  });

describe('どの API にも共通の扱い', () => {
  afterEach(() => vi.mocked(logout).mockReset());

  it('処理の結果を、途中の経路に残させずに返す', async () => {
    vi.mocked(logout).mockResolvedValue(ok(undefined));
    const response = await send('/api/viewer/logout');
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ success: true });
  });

  it('処理が返した失敗は、成功と区別できるステータスで返す', async () => {
    vi.mocked(logout).mockResolvedValue(err({ message: '失敗しました' }));
    const response = await send('/api/viewer/logout');
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      success: false,
      error: { message: '失敗しました' },
    });
  });

  it('別のサイトのページから送られた保存は断る', async () => {
    const response = await send('/api/viewer/logout', {
      headers: { origin: 'https://evil.example.com' },
    });
    expect(response.status).toBe(403);
    expect(logout).not.toHaveBeenCalled();
  });

  it(
    '処理の中で投げられた例外は、内部の事情を含めずに返す',
    { meta: { commonEvidence: ['hono-internal-failure'] } },
    async () => {
      vi.mocked(logout).mockRejectedValue(new Error('接続先の名前'));
      const response = await send('/api/viewer/logout');
      expect(response.status).toBe(500);
      expect(await response.text()).not.toContain('接続先の名前');
    },
  );

  it('スキーマに合わない内容は、処理に渡さずに、結果の形の失敗で返す', async () => {
    const response = await send('/api/signup', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: {}, isResend: false }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      success: false,
      error: { message: expect.any(String) },
    });
  });

  it('大きすぎる内容は、読み込まずに断る', async () => {
    const response = await send('/api/signup', {
      headers: { 'Content-Type': 'application/json' },
      body: 'x'.repeat(6 * 1024 * 1024 + 1),
    });
    expect(response.status).toBe(413);
  });
});
