import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

const { createClientMock, searchFeedbacksMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  searchFeedbacksMock: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({ createClient: createClientMock }));
vi.mock('@/app/(main)/feedback/adapter', () => ({
  searchFeedbacks: searchFeedbacksMock,
}));

describe('GET /api/feedback/search', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it.each([
    { user: { user_id: 'app-user-id' }, query: '', shouldSearch: true },
    { user: null, query: '', shouldSearch: true },
    {
      user: { user_id: 'app-user-id' },
      query: '?statuses=',
      shouldSearch: false,
    },
    { user: null, query: '?mine=true', shouldSearch: false },
  ])('検索条件 $query とユーザー $user に応じて結果と userId を返す', async ({
    user,
    query,
    shouldSearch,
  }) => {
    const userQuery = {
      select: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: user }),
    };
    const rpc = vi.fn().mockReturnValue(userQuery);
    createClientMock.mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'auth-user-id' } },
        }),
      },
      rpc,
    });
    searchFeedbacksMock.mockResolvedValue({
      success: true,
      data: { feedbacks: [], totalCount: 0 },
    });

    const response = await GET(
      new NextRequest(`http://localhost/api/feedback/search${query}`),
    );

    expect(rpc).toHaveBeenCalledWith('get_current_user', undefined, {
      get: true,
    });
    expect(searchFeedbacksMock).toHaveBeenCalledTimes(shouldSearch ? 1 : 0);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      feedbacks: [],
      totalCount: 0,
      userId: user?.user_id ?? null,
    });
  });
});
