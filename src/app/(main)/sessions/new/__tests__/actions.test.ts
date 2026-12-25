import { beforeEach, describe, expect, it, vi } from 'vitest';

import { searchScenariosForSessionAction, searchUsersAction } from '../actions';

import { scenarioFixture } from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailPanel/fixtures';
import {
  getScenarioById,
  searchScenarios,
} from '@/app/(main)/scenarios/adapter';
import { ok } from '@/types/result';

vi.mock('@/app/(main)/scenarios/adapter', () => ({
  getScenarioById: vi.fn(),
  searchScenarios: vi.fn(),
}));
const { filterUsers } = vi.hoisted(() => ({
  filterUsers: vi.fn((_filter: string) => ({
    limit: async () => ({ data: [], error: null }),
  })),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'auth-user' } } }),
    },
    from: () => ({ select: () => ({ or: filterUsers }) }),
  })),
}));
vi.mock('@/lib/currentUser', () => ({
  getCurrentUserId: async () => ({ success: true, data: 'viewer' }),
}));
vi.mock('@/app/(main)/sessions/revalidateSession', () => ({
  revalidateSession: vi.fn(),
}));

describe('searchScenariosForSessionAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { params: { scenarioName: scenarioFixture.name }, search: searchScenarios },
    {
      params: { scenarioId: scenarioFixture.scenarioId },
      search: getScenarioById,
    },
  ])('検索結果にHO種別と画像を渡す ($params)', async ({ params, search }) => {
    vi.mocked(searchScenarios).mockResolvedValue(
      ok({ scenarios: [scenarioFixture], totalCount: 1 }),
    );
    vi.mocked(getScenarioById).mockResolvedValue(ok(scenarioFixture));

    const result = await searchScenariosForSessionAction(params);

    expect(search).toHaveBeenCalledOnce();
    expect(result).toEqual(
      ok([
        expect.objectContaining({
          scenarioId: scenarioFixture.scenarioId,
          handoutType: 'SECRET',
          scenarioImageUrl: scenarioFixture.scenarioImageUrl,
        }),
      ]),
    );
  });
});

describe('searchUsersAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ['区切りの記号', 'a,b)c', String.raw`ilike."%a,b)c%"`],
    ['引用符', 'a"b', String.raw`ilike."%a\"b%"`],
    ['バックスラッシュ', String.raw`a\b`, String.raw`ilike."%a\\\\b%"`],
    ['ワイルドカード', '50%_a', String.raw`ilike."%50\\%\\_a%"`],
    ['アスタリスク', 'a*b', String.raw`imatch."a\\*b"`],
  ])('%sを含む語を、1つの文字列として名前とニックネームから探す', async (_name, query, filter) => {
    expect(await searchUsersAction(query)).toEqual(ok([]));
    expect(filterUsers).toHaveBeenCalledExactlyOnceWith(
      `user_name.${filter},nickname.${filter}`,
    );
  });
});
