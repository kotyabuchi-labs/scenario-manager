import { AuthSessionMissingError } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkUserNameAvailability,
  leaveSignup,
  registerUser,
} from '../actions';

import { DISCORD_LOGIN_MARKER_NAME } from '@/lib/discordLoginMarker';
import { PROFILE_TEXT_MAX_LENGTH } from '@/lib/profileFields';

const {
  createClient,
  findUser,
  getUser,
  signOut,
  deleteCookie,
  rpc,
  lookup,
  logError,
  syncDiscordAvatar,
  deleteAvatar,
} = vi.hoisted(() => ({
  createClient: vi.fn(),
  findUser: vi.fn(),
  getUser: vi.fn(),
  signOut: vi.fn(),
  deleteCookie: vi.fn(),
  rpc: vi.fn(),
  lookup: vi.fn(),
  logError: vi.fn(),
  syncDiscordAvatar: vi.fn(),
  deleteAvatar: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ delete: deleteCookie }),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient,
  createDbClient: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: findUser }) }),
    }),
  }),
}));
vi.mock('@/lib/storage/discordAvatar', () => ({
  syncDiscordAvatar,
  deleteAvatar,
}));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({ error: logError }),
}));

const basicProfile = {
  userName: 'taro_trpg',
  nickname: '太郎',
  discordDmEnabled: true,
};
const DISCORD_AVATAR_URL =
  'https://cdn.discordapp.com/avatars/1/8c85bf4ea0a17e2ece14a747121ea01d.png';
const RPC = 'register_current_user';
const COPIED_AVATAR = '/api/avatars/01JABCDEFGHJKMNPQRSTVWXYZ0/x.png';

describe('checkUserNameAvailability', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('規則に合わない値は、DB に問い合わせずに失敗にする', async () => {
    expect(await checkUserNameAvailability('taro trpg')).toEqual({
      success: false,
      error: null,
    });
    expect(findUser).not.toHaveBeenCalled();
  });

  it(
    'DB の失敗は、使えるとも使えないとも返さず、理由を記録にだけ残す',
    {
      meta: {
        commonEvidence: [
          'user-name-check-read-result',
          'user-name-check-safe-response',
          'user-name-check-log',
        ],
      },
    },
    async () => {
      const error = {
        code: '57014',
        message: 'canceling statement due to timeout',
      };
      findUser.mockResolvedValue({ data: null, error });
      expect(await checkUserNameAvailability('taro')).toEqual({
        success: false,
        error: null,
      });
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        ['ユーザーIDの確認に失敗しました: ', ''],
        error,
      );
    },
  );
});

describe('registerUser', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    createClient.mockResolvedValue({
      auth: { getUser },
      rpc: (name: string, args?: unknown) =>
        name === 'get_current_user'
          ? { select: () => ({ maybeSingle: lookup }) }
          : rpc(name, args),
    });
    getUser.mockResolvedValue({ data: { user: { id: 'auth-user-123' } } });
    rpc.mockResolvedValue({ error: null });
    syncDiscordAvatar.mockResolvedValue({ success: true, data: null });
    deleteAvatar.mockResolvedValue({ success: true, data: undefined });
  });

  describe('アイコン', () => {
    beforeEach(() => {
      getUser.mockResolvedValue({
        data: {
          user: {
            id: 'auth-user-123',
            user_metadata: {
              avatar_url: 'https://lh3.googleusercontent.com/a/photo',
            },
            identities: [
              {
                provider: 'discord',
                id: '1',
                identity_data: { avatar_url: DISCORD_AVATAR_URL },
              },
            ],
          },
        },
      });
    });

    it('R2 に写したアイコンの経路を登録する', async () => {
      syncDiscordAvatar.mockResolvedValue({
        success: true,
        data: COPIED_AVATAR,
      });

      const result = await registerUser(basicProfile, false);

      expect(result.success).toBe(true);
      expect(syncDiscordAvatar).toHaveBeenCalledWith({
        userId: result.success ? result.data : '',
        discordAvatarUrl: DISCORD_AVATAR_URL,
        currentImage: null,
      });
      expect(rpc).toHaveBeenCalledWith(
        RPC,
        expect.objectContaining({ p_image: COPIED_AVATAR }),
      );
    });

    it(
      '写せなくても登録は止めず、画像なしで登録する',
      { meta: { criteria: ['auth.avatar.first-registration-failure'] } },
      async () => {
        syncDiscordAvatar.mockResolvedValue({
          success: false,
          error: new Error('fetch failed'),
        });

        const result = await registerUser(basicProfile, false);

        expect(result).toEqual({ success: true, data: expect.any(String) });
        expect(rpc).toHaveBeenCalledExactlyOnceWith(RPC, {
          p_user_id: result.success ? result.data : '',
          p_user_name: 'taro_trpg',
          p_nickname: '太郎',
          p_dm_enabled: true,
        });
      },
    );

    it('登録に失敗したら、写したアイコンを消す', async () => {
      syncDiscordAvatar.mockResolvedValue({
        success: true,
        data: COPIED_AVATAR,
      });
      rpc.mockResolvedValue({ error: { code: '42501', message: 'denied' } });

      const result = await registerUser(basicProfile, false);

      expect(result.success).toBe(false);
      expect(deleteAvatar).toHaveBeenCalledExactlyOnceWith(
        COPIED_AVATAR,
        expect.any(String),
      );
    });
  });

  it('任意項目が空なら、値を送らずに登録する', async () => {
    const result = await registerUser(
      {
        ...basicProfile,
        bio: '',
        favoriteScenarios: '',
      },
      false,
    );

    expect(result).toEqual({ success: true, data: expect.any(String) });
    expect(rpc).toHaveBeenCalledExactlyOnceWith(RPC, {
      p_user_id: result.success ? result.data : '',
      p_user_name: 'taro_trpg',
      p_nickname: '太郎',
      p_dm_enabled: true,
    });
  });

  it('任意項目と、受け取らない回答も登録できる', async () => {
    const result = await registerUser(
      {
        ...basicProfile,
        bio: '自己紹介テキスト',
        favoriteScenarios: '好きなシナリオ',
        discordDmEnabled: false,
      },
      false,
    );

    expect(result.success).toBe(true);
    expect(rpc).toHaveBeenCalledExactlyOnceWith(
      RPC,
      expect.objectContaining({
        p_bio: '自己紹介テキスト',
        p_favorite_scenarios: '好きなシナリオ',
        p_dm_enabled: false,
      }),
    );
  });

  it('DM 通知の回答が無い入力は、受け取らない扱いで補わずに拒否する', async () => {
    const { discordDmEnabled: _, ...withoutAnswer } = basicProfile;

    // Server Action は型の外から呼べるので、実行時に欠けている場合を確かめる
    const result = await registerUser(
      withoutAnswer as typeof basicProfile,
      false,
    );

    expect(result).toEqual({
      success: false,
      error: { message: 'DM通知を受け取るかどうかを選んでください' },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    {
      input: { ...basicProfile, userName: '', nickname: '' },
      message: 'ユーザーIDは2文字以上で入力してください',
    },
    {
      input: {
        ...basicProfile,
        bio: 'あ'.repeat(PROFILE_TEXT_MAX_LENGTH + 1),
      },
      message: `自己紹介は${PROFILE_TEXT_MAX_LENGTH}文字以内で入力してください`,
    },
  ])('入力が無効なら最初のエラーを返す（%#）', async ({ input, message }) => {
    expect(await registerUser(input, false)).toEqual({
      success: false,
      error: { message: message },
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('23505はユーザーID欄の重複エラーとして返す', async () => {
    rpc.mockResolvedValue({
      error: {
        code: '23505',
        message:
          'duplicate key value violates unique constraint "users_user_name_unique"',
      },
    });

    expect(await registerUser(basicProfile, false)).toEqual({
      success: false,
      error: {
        message: 'このユーザーIDは既に使用されています',
        field: 'userName',
      },
    });
  });

  it('ユーザーID以外の一意制約違反は固定文を返す', async () => {
    const error = {
      code: '23505',
      message:
        'duplicate key value violates unique constraint "users_auth_user_id_unique"',
    };
    rpc.mockResolvedValue({ error });

    expect(await registerUser(basicProfile, false)).toEqual({
      success: false,
      error: { message: 'ユーザー登録を完了できませんでした' },
    });
    expect(logError).toHaveBeenCalledWith(expect.any(Array), error);
  });

  describe('応答が途切れたあとの送り直し', () => {
    const REGISTERED = {
      user_id: 'user-1',
      user_name: 'taro_trpg',
      nickname: '太郎',
      bio: null,
      favorite_scenarios: null,
      discord_dm_enabled: true,
    };
    const failure = {
      success: false,
      error: { message: 'ユーザー登録を完了できませんでした' },
    };
    beforeEach(() => {
      rpc.mockResolvedValue({
        error: {
          code: '23505',
          message:
            'duplicate key value violates unique constraint "users_auth_user_id_unique"',
        },
      });
      lookup.mockResolvedValue({ data: REGISTERED, error: null });
    });

    it('同じ内容の登録が済んでいれば、その利用者で成功にする', async () => {
      expect(await registerUser(basicProfile, true)).toEqual({
        success: true,
        data: 'user-1',
      });
    });

    it('送り直しでなければ、済んでいる登録でも失敗にする', async () => {
      expect(await registerUser(basicProfile, false)).toEqual(failure);
      expect(lookup).not.toHaveBeenCalled();
    });

    it('内容の違う登録や、登録を読めないときは失敗にする', async () => {
      for (const found of [
        { data: { ...REGISTERED, discord_dm_enabled: false }, error: null },
        { data: { ...REGISTERED, bio: '別の自己紹介' }, error: null },
        { data: null, error: null },
        { data: null, error: { code: '57014', message: 'timeout' } },
      ]) {
        lookup.mockResolvedValue(found);
        expect(await registerUser(basicProfile, true)).toEqual(failure);
      }
    });
  });

  it('その他のDBエラーは記録し、利用者には固定文を返す', async () => {
    const error = { code: '42501', message: 'permission denied for users' };
    rpc.mockResolvedValue({ error });

    expect(await registerUser(basicProfile, false)).toEqual({
      success: false,
      error: { message: 'ユーザー登録を完了できませんでした' },
    });
    expect(logError).toHaveBeenCalledWith(expect.any(Array), error);
  });

  it('ログインが切れていたら、登録の失敗にログインが要ることを続けて返す', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });

    expect(await registerUser(basicProfile, false)).toEqual({
      success: false,
      error: {
        message: 'ユーザー登録を完了できませんでした。ログインが必要です',
      },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('認証の障害は記録し、未ログインとせずに固定文を返す', async () => {
    const error = new Error('fetch failed');
    getUser.mockResolvedValue({ data: { user: null }, error });

    expect(await registerUser(basicProfile, false)).toEqual({
      success: false,
      error: { message: 'ユーザー登録を完了できませんでした' },
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(expect.any(Array), error);
  });

  it('例外を記録し、利用者には固定文を返す', async () => {
    const error = new Error('internal connection error');
    createClient.mockRejectedValue(error);

    expect(await registerUser(basicProfile, false)).toEqual({
      success: false,
      error: { message: 'ユーザー登録を完了できませんでした' },
    });
    expect(logError).toHaveBeenCalledWith(expect.any(Array), error);
  });
});

describe('leaveSignup', () => {
  const DISCARD = 'discard_current_unregistered_account';
  const failure = {
    success: false,
    error: { message: 'ログイン方法を選び直せませんでした' },
  };

  beforeEach(() => {
    vi.resetAllMocks();
    createClient.mockResolvedValue({ auth: { signOut }, rpc });
    rpc.mockResolvedValue({ error: null });
    signOut.mockResolvedValue({ error: null });
  });

  it('認証の記録を消してから、ログインしていない状態に戻す', async () => {
    expect(await leaveSignup()).toEqual({ success: true, data: undefined });
    expect(rpc).toHaveBeenCalledExactlyOnceWith(DISCARD);
    expect(rpc).toHaveBeenCalledBefore(signOut);
    expect(deleteCookie).toHaveBeenCalledExactlyOnceWith(
      DISCORD_LOGIN_MARKER_NAME,
    );
  });

  it(
    '認証の記録を消せなければ、ログアウトせずに失敗にし、理由はログだけに残す',
    { meta: { commonEvidence: ['signup-leave-discard-failure'] } },
    async () => {
      const error = { code: '57014', message: 'timeout' };
      rpc.mockResolvedValue({ error });

      expect(await leaveSignup()).toEqual(failure);
      expect(signOut).not.toHaveBeenCalled();
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.any(Array),
        error,
      );
    },
  );

  it(
    'ログアウトだけできなかったときも失敗にし、もう一度呼べば続きから片付く',
    { meta: { commonEvidence: ['signup-leave-sign-out-failure'] } },
    async () => {
      signOut.mockResolvedValueOnce({ error: new Error('fetch failed') });

      expect(await leaveSignup()).toEqual(failure);
      expect(deleteCookie).not.toHaveBeenCalled();
      expect(await leaveSignup()).toEqual({ success: true, data: undefined });
    },
  );
});
