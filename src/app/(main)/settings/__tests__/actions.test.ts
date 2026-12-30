import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateDiscordDmPreference } from '../actions';

const { getUser, rpc } = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
  createDbClient: async () => ({ rpc }),
}));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: getUser }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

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
