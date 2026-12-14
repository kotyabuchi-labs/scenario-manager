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
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: user }),
    };
    createClientMock.mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'auth-user-id' } },
        }),
      },
      from: vi.fn().mockReturnValue(userQuery),
    });
    searchFeedbacksMock.mockResolvedValue({
      success: true,
      data: { feedbacks: [], totalCount: 0 },
    });

    const response = await GET(
      new NextRequest(`http://localhost/api/feedback/search${query}`),
    );

    expect(userQuery.eq).toHaveBeenCalledWith('auth_user_id', 'auth-user-id');
    expect(searchFeedbacksMock).toHaveBeenCalledTimes(shouldSearch ? 1 : 0);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      feedbacks: [],
      totalCount: 0,
      userId: user?.user_id ?? null,
    });
  });
});
