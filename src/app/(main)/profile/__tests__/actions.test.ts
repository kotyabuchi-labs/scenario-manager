import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateProfile } from '../actions';
import { getUserByAuthUserId, updateUserProfile } from '../adapter';

import { err } from '@/types/result';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-user' } } }) },
  }),
}));
vi.mock('../adapter', () => ({
  getUserByAuthUserId: vi.fn(),
  updateUserProfile: vi.fn(),
}));

const input = { userName: 'taro.trpg', nickname: '太郎', bio: '' };

describe('updateProfile', () => {
  beforeEach(() => {
    vi.mocked(getUserByAuthUserId).mockResolvedValue({
      success: true,
      data: { userId: 'user-1' },
    } as Awaited<ReturnType<typeof getUserByAuthUserId>>);
  });

  it(
    '重複以外の失敗では DB の文を返さず、決まった文言を返す',
    {
      meta: { criteria: ['profile.update.failure'] },
    },
    async () => {
      vi.mocked(updateUserProfile).mockResolvedValue(
        err(new Error('duplicate key value violates check constraint')),
      );

      await expect(updateProfile(input)).resolves.toEqual(
        err({ message: 'プロフィールの更新に失敗しました' }),
      );
    },
  );
});
