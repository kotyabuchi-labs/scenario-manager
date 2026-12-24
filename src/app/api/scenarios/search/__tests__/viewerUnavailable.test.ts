import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import {
  scenarios as listItems,
  systems,
} from '@/app/(main)/scenarios/_components/ScenarioListPanel/fixtures';
import {
  getScenarioCategoryCounts,
  searchScenarios,
} from '@/app/(main)/scenarios/adapter';
import { ok } from '@/types/result';

const { getUser, maybeSingle } = vi.hoisted(() => ({
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: () => ({ select: () => ({ maybeSingle }) }),
  }),
}));
vi.mock('@/app/(main)/scenarios/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/(main)/scenarios/adapter')>()),
  searchScenarios: vi.fn(),
  getScenarioCategoryCounts: vi.fn(),
}));

const search = async (query = '') => {
  const response = await GET(
    new NextRequest(`http://localhost/api/scenarios/search${query}`),
  );
  return { status: response.status, body: await response.json() };
};

const failViewer = {
  認証の障害: () =>
    getUser.mockResolvedValue({
      data: { user: null },
      error: new Error('fetch failed'),
    }),
  利用者情報の取得の失敗: () => {
    getUser.mockResolvedValue({ data: { user: { id: 'auth' } }, error: null });
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'db' } });
  },
};

describe('GET /api/scenarios/search', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const [scenario] = listItems;
    const [system] = systems;
    if (!scenario || !system) throw new Error('fixture がありません');
    vi.mocked(searchScenarios).mockResolvedValue(
      ok({ scenarios: [{ ...scenario, system }], totalCount: 1 }),
    );
    vi.mocked(getScenarioCategoryCounts).mockResolvedValue(
      ok({ all: 1, fav: null, played: null, unplayed: null }),
    );
  });

  it('未ログインなら、お気に入りを未登録として返す', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { __isAuthError: true, name: 'AuthSessionMissingError' },
    });

    expect(await search()).toMatchObject({
      status: 200,
      body: { scenarios: [{ isFavorite: false }], categoryCounts: { all: 1 } },
    });
  });

  it.each(
    Object.entries(failViewer),
  )('%sでは一覧を返し、お気に入りと分類の件数を「確認できなかった」にする', async (_, fail) => {
    fail();

    expect(await search()).toMatchObject({
      status: 200,
      body: {
        scenarios: [{ isFavorite: null }],
        categoryCounts: { all: null, fav: null },
      },
    });
    expect(getScenarioCategoryCounts).not.toHaveBeenCalled();
  });

  it(
    '利用者を確認できないまま個人の分類で絞り込むと、0件ではなく503を返す',
    {
      meta: {
        criteria: ['scenarios.browse.error.category-viewer-unavailable'],
      },
    },
    async () => {
      for (const fail of Object.values(failViewer)) {
        fail();
        for (const query of ['?is=fav', '?notIs=played']) {
          expect(await search(query)).toEqual({
            status: 503,
            body: {
              error:
                '利用者を確認できませんでした。時間をおいて再度お試しください',
            },
          });
        }
      }
      expect(searchScenarios).not.toHaveBeenCalled();
    },
  );
});
