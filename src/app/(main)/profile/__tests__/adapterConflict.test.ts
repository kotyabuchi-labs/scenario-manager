import { describe, expect, it, vi } from 'vitest';

import { updateUserProfile } from '../adapter';

const updateError = {
  code: '23505',
  message:
    'duplicate key value violates unique constraint "users_user_name_unique"',
};

vi.mock('@/lib/supabase/server', () => ({
  createDbClient: async () => ({
    from: () => ({
      // 事前の重複チェックでは、まだ誰も使っていない
      select: () => ({
        eq: () => ({
          neq: () => ({ maybeSingle: async () => ({ data: null }) }),
        }),
      }),
      // 更新するまでの間に、他の利用者が同じユーザーIDを取った
      update: () => ({
        eq: () => ({
          select: () => ({
            single: async () => ({ data: null, error: updateError }),
          }),
        }),
      }),
    }),
  }),
}));

describe('updateUserProfile', () => {
  it(
    '確認のあとに同じユーザーIDを取られたときも、重複のエラーを返す',
    { meta: { criteria: ['profile.input.user-name-taken-field'] } },
    async () => {
      const result = await updateUserProfile('user-1', {
        userName: 'taro.trpg',
        nickname: '太郎',
        bio: undefined,
      });

      expect(result).toMatchObject({
        success: false,
        error: { message: 'このユーザーIDは既に使用されています' },
      });
    },
  );
});
