import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateDiscordDmPreference, updateProfile } from '../actions';

const { getUser, rpc, save } = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  save: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
  createDbClient: async () => ({
    rpc,
    from: () => ({
      update: () => ({ eq: () => ({ select: () => ({ single: save }) }) }),
    }),
  }),
}));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: getUser }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const INPUT = { userName: 'taro', nickname: '太郎', bio: '' };

describe('updateProfile の失敗', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({ success: true, data: '01HUSER' });
  });

  const expectFixedMessage = async (
    error: object,
    message: string,
    field?: 'userName',
  ) => {
    save.mockResolvedValue({ data: null, error });
    expect(await updateProfile(INPUT)).toEqual({
      success: false,
      error: field ? { message, field } : { message },
    });
  };

  it(
    'DB の失敗は、DB の文言を返さずに決まった文言で返す',
    { meta: { criteria: ['profile.update.failed'] } },
    async () => {
      await expectFixedMessage(
        { code: '57014', message: 'canceling statement due to timeout' },
        'プロフィールを更新できませんでした',
      );
    },
  );

  it('一意制約の違反は、ユーザーIDの重複だけをそうと伝える', async () => {
    const duplicate = (constraint: string) => ({
      code: '23505',
      message: `duplicate key value violates unique constraint "${constraint}"`,
    });
    await expectFixedMessage(
      duplicate('users_user_name_unique'),
      'このユーザーIDは既に使用されています',
      'userName',
    );
    await expectFixedMessage(
      duplicate('users_auth_user_id_unique'),
      'プロフィールを更新できませんでした',
    );
  });

  it('規則に合わない値は、保存せずにその理由を返す', async () => {
    expect(await updateProfile({ ...INPUT, userName: 'a' })).toEqual({
      success: false,
      error: { message: 'ユーザーIDは2文字以上で入力してください' },
    });
    expect(save).not.toHaveBeenCalled();
  });
});

describe('updateDiscordDmPreference の失敗', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('利用者を確認できなければ、保存せずにその理由を返す', async () => {
    const failure = {
      success: false,
      error: {
        reason: 'unavailable',
        message: '利用者を確認できませんでした。時間をおいて再度お試しください',
      },
    };
    getUser.mockResolvedValue(failure);
    expect(await updateDiscordDmPreference(true)).toEqual(failure);
    expect(rpc).not.toHaveBeenCalled();
  });
});
