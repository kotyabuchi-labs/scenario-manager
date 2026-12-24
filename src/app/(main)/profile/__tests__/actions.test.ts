import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateProfile } from '../actions';
import { updateUserProfile } from '../adapter';

import { getCurrentUser } from '@/db/currentUser';
import { err } from '@/types/result';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-user' } } }) },
  }),
}));
vi.mock('@/db/currentUser', () => ({ getCurrentUser: vi.fn() }));
vi.mock('../adapter', () => ({
  saveDiscordDmPreference: vi.fn(),
  updateUserProfile: vi.fn(),
}));

const input = { userName: 'taro.trpg', nickname: '太郎', bio: '' };

describe('updateProfile', () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      success: true,
      data: { userId: 'user-1' },
    } as Awaited<ReturnType<typeof getCurrentUser>>);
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
