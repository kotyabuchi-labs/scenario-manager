import { beforeEach, describe, expect, it, vi } from 'vitest';

import { searchScenariosForSessionAction } from '../actions';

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
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'auth-user' } } }),
    },
  })),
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
