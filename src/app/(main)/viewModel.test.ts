import {
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { app } from '@/server/app';

const { createClient, getUser, logError, maybeSingle } = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  logError: vi.fn(),
  maybeSingle: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: logError }) }));
vi.mock('next/headers', () => ({ cookies: async () => new Map() }));

const readViewer = async () => {
  const response = await app.request('/api/viewer');
  expect(response.status).toBe(200);
  return response.json();
};

describe('外枠の内容（GET /api/viewer）', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    createClient.mockResolvedValue({
      auth: { getUser },
      rpc: () => ({ maybeSingle }),
    });
    getUser.mockResolvedValue({
      data: { user: { id: 'auth-1', identities: [], user_metadata: {} } },
      error: null,
    });
  });

  it(
    'ログインしていない人には、エラーにせず、そのことを返す',
    { meta: { commonEvidence: ['viewer-guest'] } },
    async () => {
      getUser.mockResolvedValue({
        data: { user: null },
        error: new AuthSessionMissingError(),
      });

      expect(await readViewer()).toEqual({
        success: true,
        data: {
          user: null,
          signupAccount: null,
          isUnavailable: false,
          needsDiscordDmAnswer: false,
        },
      });
    },
  );

  it(
    '初回の登録を終えていない人には、登録に使うアカウントを返す',
    { meta: { commonEvidence: ['viewer-unregistered'] } },
    async () => {
      maybeSingle.mockResolvedValue({ data: null, error: null });

      expect(await readViewer()).toMatchObject({
        data: {
          user: null,
          signupAccount: expect.any(Object),
          isUnavailable: false,
        },
      });
    },
  );

  it(
    '認証か利用者情報を確かめられないときは、未ログインとも未登録とも分け、原因はログにだけ残す',
    { meta: { commonEvidence: ['viewer-unavailable'] } },
    async () => {
      const unavailable = {
        success: true,
        data: {
          user: null,
          signupAccount: null,
          isUnavailable: true,
          needsDiscordDmAnswer: false,
        },
      };
      maybeSingle.mockResolvedValue({
        data: null,
        error: { message: '接続先の名前', code: '57014' },
      });
      expect(await readViewer()).toEqual(unavailable);
      expect(logError).toHaveBeenCalledTimes(1);

      getUser.mockResolvedValue({
        data: { user: null },
        error: new AuthRetryableFetchError('接続先の名前', 0),
      });
      expect(await readViewer()).toEqual(unavailable);
      expect(logError).toHaveBeenCalledTimes(2);
    },
  );
});
