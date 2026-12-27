import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { currentUserFailureResponse, getCurrentUserId } from '../currentUser';

import { err, ok } from '@/types/result';

const { createClient, getUser, logError, maybeSingle } = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  logError: vi.fn(),
  maybeSingle: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: logError }) }));

const signedOut = (error: Error) => ({ data: { user: null }, error });

describe('getCurrentUserId', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    createClient.mockResolvedValue({
      auth: { getUser },
      rpc: () => ({ select: () => ({ maybeSingle }) }),
    });
    getUser.mockResolvedValue({
      data: { user: { id: 'auth-1' } },
      error: null,
    });
    maybeSingle.mockResolvedValue({ data: { user_id: 'user-1' }, error: null });
  });

  it('登録済みの利用者がログインしていれば、アプリの利用者 ID を返す', async () => {
    expect(await getCurrentUserId()).toEqual(ok('user-1'));
  });

  const SIGNED_OUT: [string, Error][] = [
    ['セッションが無い', new AuthSessionMissingError()],
    [
      'ログインの期限が切れている',
      new AuthApiError('invalid JWT', 401, 'bad_jwt'),
    ],
    [
      '認証の利用者が消えている',
      new AuthApiError('not found', 403, 'user_not_found'),
    ],
    [
      '期限切れの更新が拒否された',
      new AuthApiError('invalid token', 400, 'refresh_token_not_found'),
    ],
    [
      '更新に使う情報が使用済みになっている',
      new AuthApiError('already used', 400, 'refresh_token_already_used'),
    ],
    [
      'ログインの情報を付けずに問い合わせた',
      new AuthApiError('no authorization', 401, 'no_authorization'),
    ],
    [
      'ログインの有効期間が終わっている',
      new AuthApiError('expired', 400, 'session_expired'),
    ],
  ];
  it(
    'ログインが無いか切れているときは、ログインが必要なことを返す',
    { meta: { commonEvidence: ['current-user-signed-out'] } },
    async () => {
      for (const [name, error] of SIGNED_OUT) {
        getUser.mockResolvedValue(signedOut(error));

        expect(await getCurrentUserId(), name).toEqual(
          err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
        );
      }
    },
  );

  const UNAVAILABLE: [string, Error][] = [
    ['通信に失敗した', new AuthRetryableFetchError('fetch failed', 0)],
    ['認証サーバーが応答しない', new AuthRetryableFetchError('timeout', 504)],
    [
      '認証サーバーが失敗を返した',
      new AuthApiError('internal', 500, 'unexpected_failure'),
    ],
    [
      '問い合わせが多すぎる',
      new AuthApiError('rate limit', 429, 'over_request_rate_limit'),
    ],
  ];
  it(
    '認証の問い合わせに失敗したときは、未ログインとせず、確認できないことを返し、原因をログに残す',
    {
      meta: {
        commonEvidence: ['current-user-auth-unavailable'],
        criteria: ['notifications.error.viewer-check#auth'],
      },
    },
    async () => {
      for (const [name, error] of UNAVAILABLE) {
        logError.mockClear();
        getUser.mockResolvedValue(signedOut(error));

        expect(await getCurrentUserId(), name).toEqual(
          err({
            reason: 'unavailable',
            message:
              '利用者を確認できませんでした。時間をおいて再度お試しください',
          }),
        );
        expect(logError, name).toHaveBeenCalledExactlyOnceWith(
          expect.anything(),
          error,
        );
      }
    },
  );

  it(
    '利用者の行が無いときは、初回の登録を終えていないことを返す',
    { meta: { commonEvidence: ['current-user-unregistered'] } },
    async () => {
      maybeSingle.mockResolvedValue({ data: null, error: null });

      expect(await getCurrentUserId()).toEqual(
        err({
          reason: 'unregistered',
          message:
            'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
        }),
      );
    },
  );

  it(
    '利用者情報の取得に失敗したときは、確認できないことを返し、原因をログに残す',
    {
      meta: {
        commonEvidence: ['current-user-profile-unavailable'],
        criteria: ['notifications.error.viewer-check#profile'],
      },
    },
    async () => {
      maybeSingle.mockResolvedValue({ data: null, error: new Error('db') });

      expect(await getCurrentUserId()).toMatchObject({
        error: { reason: 'unavailable' },
      });
      expect(logError).toHaveBeenCalledOnce();
    },
  );

  it.each([
    [
      '認証の問い合わせが例外になった',
      () => getUser.mockRejectedValue(new Error('boom')),
    ],
    [
      'クライアントを作れなかった',
      () => createClient.mockRejectedValue(new Error('boom')),
    ],
  ])('%sときは、確認できないことを返し、原因をログに残す', async (_, breakIt) => {
    breakIt();

    const result = await getCurrentUserId();

    expect(result).toMatchObject({ error: { reason: 'unavailable' } });
    expect(logError).toHaveBeenCalledOnce();
  });

  it('未ログインと未登録は障害ではないので、ログに残さない', async () => {
    getUser.mockResolvedValueOnce(signedOut(new AuthSessionMissingError()));
    maybeSingle.mockResolvedValue({ data: null, error: null });

    await getCurrentUserId();
    await getCurrentUserId();

    expect(logError).not.toHaveBeenCalled();
  });

  it('Next.js が処理の合図に使う例外は、障害とせずにそのまま投げる', async () => {
    createClient.mockImplementation(async () => redirect('/'));

    await expect(getCurrentUserId()).rejects.toThrow('NEXT_REDIRECT');
  });
});

describe('currentUserFailureResponse', () => {
  it.each([
    ['unauthenticated', 401],
    ['unregistered', 403],
    ['unavailable', 503],
  ] as const)('%s は %i と理由の文言で応答する', async (reason, status) => {
    const response = currentUserFailureResponse({ reason, message: '理由' });

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: '理由' });
  });
});
