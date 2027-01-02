import {
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { answerDiscordDm } from '../actions';

const { getUser, logError, logWarn, lookup, save } = vi.hoisted(() => ({
  getUser: vi.fn(),
  logError: vi.fn(),
  logWarn: vi.fn(),
  lookup: vi.fn(),
  save: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({ error: logError, warn: logWarn }),
}));
vi.mock('@/lib/supabase/server', () => {
  const client = {
    auth: { getUser },
    rpc: (name: string, args?: unknown) =>
      name === 'get_current_user'
        ? { maybeSingle: lookup, select: () => ({ maybeSingle: lookup }) }
        : save(name, args),
  };
  return {
    createClient: async () => client,
    createDbClient: async () => client,
  };
});

const ANSWER = { viewerId: 'user-1', enabled: true };
const DB_ERROR = { message: 'internal-host.example: timeout', code: '57014' };

/** 失敗のたびに、保存も画面の取り直しもしていないことを確かめる。 */
const expectNotSaved = () => {
  expect(save).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
};

describe('answerDiscordDm', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({
      data: { user: { id: 'auth-1' } },
      error: null,
    });
    lookup.mockResolvedValue({ data: { user_id: 'user-1' }, error: null });
    save.mockResolvedValue({ data: true, error: null });
  });

  it('保存できたら、共通レイアウトから下を取り直す', async () => {
    for (const enabled of [true, false]) {
      expect(await answerDiscordDm({ ...ANSWER, enabled }, false)).toEqual({
        success: true,
        data: undefined,
      });
      expect(save).toHaveBeenLastCalledWith('answer_current_user_discord_dm', {
        p_enabled: enabled,
      });
    }
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout');
  });

  it(
    '別の画面で回答済みなら、保存しなかったことと設定の場所を返す',
    { meta: { commonEvidence: ['discord-dm-answer-already-answered'] } },
    async () => {
      save.mockResolvedValue({ data: false, error: null });

      expect(await answerDiscordDm(ANSWER, false)).toEqual({
        success: false,
        error: {
          reason: 'already-answered',
          message:
            '別の画面ですでに回答済みのため、保存しませんでした。いまの設定は、アプリ設定の「Discord連携」で確認・変更できます',
        },
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  it(
    '未ログインなら、ログインが必要なことを返し、保存しない',
    { meta: { commonEvidence: ['discord-dm-answer-signed-out'] } },
    async () => {
      getUser.mockResolvedValue({
        data: { user: null },
        error: new AuthSessionMissingError(),
      });

      expect(await answerDiscordDm(ANSWER, false)).toEqual({
        success: false,
        error: { reason: 'viewer-changed', message: 'ログインが必要です' },
      });
      expectNotSaved();
    },
  );

  it(
    '未登録なら、登録が必要なことを返し、保存しない',
    { meta: { commonEvidence: ['discord-dm-answer-unregistered'] } },
    async () => {
      lookup.mockResolvedValue({ data: null, error: null });

      expect(await answerDiscordDm(ANSWER, false)).toEqual({
        success: false,
        error: {
          reason: 'viewer-changed',
          message:
            'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
        },
      });
      expectNotSaved();
    },
  );

  it('確認を表示したときと違う利用者なら、保存しない', async () => {
    lookup.mockResolvedValue({ data: { user_id: 'user-2' }, error: null });

    expect(await answerDiscordDm(ANSWER, false)).toEqual({
      success: false,
      error: {
        reason: 'viewer-changed',
        message: 'ログインの状態が変わったため、保存しませんでした',
      },
    });
    expectNotSaved();
  });

  it('保存の直前にログインか登録が無くなっていたら、記録を残し、利用者が変わったことを返す', async () => {
    for (const code of ['42501', 'P0002']) {
      save.mockResolvedValue({ data: null, error: { message: 'db', code } });

      expect(await answerDiscordDm(ANSWER, false), code).toEqual({
        success: false,
        error: {
          reason: 'viewer-changed',
          message: 'ログインの状態が変わったため、保存しませんでした',
        },
      });
    }
    expect(logWarn).toHaveBeenCalledTimes(2);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it(
    '認証の問い合わせに失敗したら、未ログインとせず、確認できないことを返す',
    { meta: { commonEvidence: ['discord-dm-answer-auth-unavailable'] } },
    async () => {
      getUser.mockResolvedValue({
        data: { user: null },
        error: new AuthRetryableFetchError('fetch failed', 0),
      });

      expect(await answerDiscordDm(ANSWER, false)).toEqual({
        success: false,
        error: {
          reason: 'failed',
          message: '利用者を確認できませんでした',
        },
      });
      expectNotSaved();
    },
  );

  it(
    '利用者情報の取得に失敗したら、未登録とせず、確認できないことを返す',
    { meta: { commonEvidence: ['discord-dm-answer-lookup-unavailable'] } },
    async () => {
      lookup.mockResolvedValue({ data: null, error: DB_ERROR });

      expect(await answerDiscordDm(ANSWER, false)).toEqual({
        success: false,
        error: {
          reason: 'failed',
          message: '利用者を確認できませんでした',
        },
      });
      expectNotSaved();
    },
  );

  it(
    '保存に失敗したら成功とせず、内部のエラー文を含まない文を返す',
    { meta: { commonEvidence: ['discord-dm-answer-save-failure'] } },
    async () => {
      const failure = {
        success: false,
        error: {
          reason: 'failed',
          message: '回答を保存できませんでした',
        },
      };
      save.mockResolvedValue({ data: null, error: DB_ERROR });
      expect(await answerDiscordDm(ANSWER, false)).toEqual(failure);
      save.mockRejectedValue(new TypeError('fetch failed'));
      expect(await answerDiscordDm(ANSWER, false)).toEqual(failure);
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  it(
    '保存に失敗したら、操作と原因が分かる記録を残す',
    { meta: { commonEvidence: ['discord-dm-answer-failure-log'] } },
    async () => {
      save.mockResolvedValue({ data: null, error: DB_ERROR });

      await answerDiscordDm(ANSWER, false);

      expect(logError).toHaveBeenCalledTimes(1);
      const [text, cause] = logError.mock.calls[0] ?? [];
      expect(text.join('')).toContain('DM通知の確認への回答');
      expect(cause).toMatchObject({ message: DB_ERROR.message });
    },
  );

  it('回答の形が違えば、保存しない', async () => {
    // @ts-expect-error 画面を通さない呼び出しは、型に無い値も送れる
    const result = await answerDiscordDm({ ...ANSWER, enabled: 'true' });

    expect(result).toMatchObject({
      success: false,
      error: { reason: 'failed' },
    });
    expectNotSaved();
  });

  describe('応答が途切れたあとの送り直し', () => {
    beforeEach(() => {
      save.mockResolvedValue({ data: false, error: null });
    });

    it('同じ回答が済んでいれば成功にし、違う回答や読めないときは回答済みとして断る', async () => {
      const viewer = { data: { user_id: 'user-1' }, error: null };
      for (const [found, isSettled] of [
        [{ data: { discord_dm_enabled: true }, error: null }, true],
        [{ data: { discord_dm_enabled: false }, error: null }, false],
        [{ data: null, error: DB_ERROR }, false],
      ] as const) {
        lookup.mockResolvedValueOnce(viewer).mockResolvedValueOnce(found);
        const result = await answerDiscordDm(ANSWER, true);
        expect(result).toEqual(
          isSettled
            ? { success: true, data: undefined }
            : {
                success: false,
                error: expect.objectContaining({ reason: 'already-answered' }),
              },
        );
      }
    });

    it('送り直しでなければ、同じ回答でも回答済みとして断る', async () => {
      const result = await answerDiscordDm(ANSWER, false);
      expect(result).toMatchObject({
        success: false,
        error: { reason: 'already-answered' },
      });
    });
  });
});
