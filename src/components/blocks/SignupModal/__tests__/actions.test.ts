import { beforeEach, describe, expect, it, vi } from 'vitest';

import { registerUser } from '../actions';
import { SIGNUP_DETAILS_MAX_LENGTH } from '../schema';

const {
  createClient,
  getUser,
  from,
  insert,
  logError,
  syncDiscordAvatar,
  deleteAvatar,
} = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
  logError: vi.fn(),
  syncDiscordAvatar: vi.fn(),
  deleteAvatar: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/lib/storage/discordAvatar', () => ({
  syncDiscordAvatar,
  deleteAvatar,
}));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({ error: logError }),
}));

const basicProfile = { userName: 'taro_trpg', nickname: '太郎' };
const DISCORD_AVATAR_URL =
  'https://cdn.discordapp.com/avatars/1/8c85bf4ea0a17e2ece14a747121ea01d.png';
const COPIED_AVATAR = '/api/avatars/01JABCDEFGHJKMNPQRSTVWXYZ0/x.png';

describe('registerUser', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    createClient.mockResolvedValue({ auth: { getUser }, from });
    getUser.mockResolvedValue({ data: { user: { id: 'auth-user-123' } } });
    from.mockReturnValue({ insert });
    insert.mockResolvedValue({ error: null });
    syncDiscordAvatar.mockResolvedValue({ success: true, data: null });
    deleteAvatar.mockResolvedValue({ success: true, data: undefined });
  });

  describe('アイコン', () => {
    beforeEach(() => {
      getUser.mockResolvedValue({
        data: {
          user: {
            id: 'auth-user-123',
            user_metadata: { avatar_url: DISCORD_AVATAR_URL },
          },
        },
      });
    });

    it('R2 に写したアイコンの経路を登録する', async () => {
      syncDiscordAvatar.mockResolvedValue({
        success: true,
        data: COPIED_AVATAR,
      });

      const result = await registerUser(basicProfile);

      expect(result.success).toBe(true);
      expect(syncDiscordAvatar).toHaveBeenCalledWith({
        userId: result.success ? result.userId : '',
        discordAvatarUrl: DISCORD_AVATAR_URL,
        currentImage: null,
      });
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ image: COPIED_AVATAR }),
      );
    });

    it('写せなくても登録は止めず、Discord の URL のまま登録する', async () => {
      syncDiscordAvatar.mockResolvedValue({
        success: false,
        error: new Error('fetch failed'),
      });

      const result = await registerUser(basicProfile);

      expect(result.success).toBe(true);
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ image: DISCORD_AVATAR_URL }),
      );
    });

    it('登録に失敗したら、写したアイコンを消す', async () => {
      syncDiscordAvatar.mockResolvedValue({
        success: true,
        data: COPIED_AVATAR,
      });
      insert.mockResolvedValue({ error: { code: '42501', message: 'denied' } });

      const result = await registerUser(basicProfile);

      expect(result.success).toBe(false);
      expect(deleteAvatar).toHaveBeenCalledExactlyOnceWith(
        COPIED_AVATAR,
        expect.any(String),
      );
    });
  });

  it('基本情報だけで登録できる', async () => {
    const result = await registerUser(basicProfile);

    expect(result).toEqual({ success: true, userId: expect.any(String) });
    expect(from).toHaveBeenCalledExactlyOnceWith('users');
    expect(insert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        auth_user_id: 'auth-user-123',
        user_name: 'taro_trpg',
        nickname: '太郎',
        bio: null,
        favorite_scenarios: null,
      }),
    );
  });

  it('任意項目も登録できる', async () => {
    const result = await registerUser({
      ...basicProfile,
      bio: '自己紹介テキスト',
      favoriteScenarios: '好きなシナリオ',
    });

    expect(result.success).toBe(true);
    expect(insert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        bio: '自己紹介テキスト',
        favorite_scenarios: '好きなシナリオ',
      }),
    );
  });

  it.each([
    {
      input: { userName: '', nickname: '' },
      message: 'ユーザーIDを入力してください',
    },
    {
      input: {
        ...basicProfile,
        bio: 'あ'.repeat(SIGNUP_DETAILS_MAX_LENGTH + 1),
      },
      message: `自己紹介は${SIGNUP_DETAILS_MAX_LENGTH}文字以内で入力してください`,
    },
  ])('入力が無効なら最初のエラーを返す（%#）', async ({ input, message }) => {
    expect(await registerUser(input)).toEqual({
      success: false,
      error: message,
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('23505はユーザーID欄の重複エラーとして返す', async () => {
    insert.mockResolvedValue({
      error: {
        code: '23505',
        message:
          'duplicate key value violates unique constraint "users_user_name_unique"',
      },
    });

    expect(await registerUser(basicProfile)).toEqual({
      success: false,
      error: 'このユーザーIDは既に使用されています',
      field: 'userName',
    });
  });

  it('ユーザーID以外の一意制約違反は固定文を返す', async () => {
    const error = {
      code: '23505',
      message:
        'duplicate key value violates unique constraint "users_auth_user_id_unique"',
    };
    insert.mockResolvedValue({ error });

    expect(await registerUser(basicProfile)).toEqual({
      success: false,
      error: 'ユーザー登録に失敗しました',
    });
    expect(logError).toHaveBeenCalledWith(expect.any(Array), error);
  });

  it('その他のDBエラーは記録し、利用者には固定文を返す', async () => {
    const error = { code: '42501', message: 'permission denied for users' };
    insert.mockResolvedValue({ error });

    expect(await registerUser(basicProfile)).toEqual({
      success: false,
      error: 'ユーザー登録に失敗しました',
    });
    expect(logError).toHaveBeenCalledWith(expect.any(Array), error);
  });

  it('例外を記録し、利用者には固定文を返す', async () => {
    const error = new Error('internal connection error');
    createClient.mockRejectedValue(error);

    expect(await registerUser(basicProfile)).toEqual({
      success: false,
      error: 'ユーザー登録に失敗しました',
    });
    expect(logError).toHaveBeenCalledWith(expect.any(Array), error);
  });
});
