import { QueryClientProvider, useInfiniteQuery } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setFavoriteForCurrentUserAction } from '../../[id]/actions';
import { scenarioListKeys, scenarioListQueryOptions } from '../../listQuery';
import { DEFAULT_FILTER } from '../../searchParams';
import { createScenario } from '../ScenarioListPanel/fixtures';
import { ScenarioFavoriteButton } from './ScenarioFavoriteButton';

import { createTestQueryClient } from '@/__tests__/helpers/queryClient';
import { AuthPromptContext } from '@/components/blocks/AuthPrompt/authPromptContext';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getAppLogger } from '@/lib/logger';
import { UNKNOWN_SAVE_OUTCOME } from '@/lib/saveFailureMessage';
import { ok, type Result } from '@/types/result';

import type { InfiniteData } from '@tanstack/react-query';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { SearchResult } from '../../interface';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock('@/context', () => ({ useAuth }));
vi.mock('../../[id]/actions', () => ({
  setFavoriteForCurrentUserAction: vi.fn(),
}));

const scenarioId = 'scenario-seaside';
const scenarioName = '海辺のあいまいな約束';
const buttonName = '「海辺のあいまいな約束」をお気に入り';
const saveErrorMessage = 'お気に入りを保存できませんでした';
const listOptions = scenarioListQueryOptions(
  'viewer',
  DEFAULT_FILTER,
  'newest',
);
const otherListKey = scenarioListKeys.list('viewer', DEFAULT_FILTER, 'oldest');
const scenario = createScenario({ scenarioId, name: scenarioName });
const otherScenario = createScenario({ scenarioId: 'other', isFavorite: true });
const firstPage: SearchResult = {
  scenarios: [otherScenario],
  totalCount: 2,
  categoryCounts: { all: 2, fav: 1, played: 0, unplayed: 2 },
};
const secondPage: SearchResult = { ...firstPage, scenarios: [scenario] };
const cachedList: InfiniteData<SearchResult, number> = {
  pages: [firstPage, secondPage],
  pageParams: [0, 20],
};

type LoadListPage = () => Promise<SearchResult>;

const FavoriteButtonFromList = ({ loadPage }: { loadPage: LoadListPage }) => {
  const { data } = useInfiniteQuery({
    ...listOptions,
    initialData: cachedList,
    queryFn: loadPage,
  });
  const isFavorite = data?.pages
    .flatMap((page) => page.scenarios)
    .find((item) => item.scenarioId === scenarioId)?.isFavorite;

  return (
    <ScenarioFavoriteButton
      scenarioId={scenarioId}
      name={scenarioName}
      isFavorite={isFavorite ?? false}
    />
  );
};

const setup = (isFavorite = false, loadPage?: LoadListPage) => {
  const queryClient = createTestQueryClient();
  const openAuthPrompt = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <JotaiProvider>
        <SystemMessage />
        <AuthPromptContext value={openAuthPrompt}>
          {loadPage ? (
            <FavoriteButtonFromList loadPage={loadPage} />
          ) : (
            <ScenarioFavoriteButton
              scenarioId={scenarioId}
              name={scenarioName}
              isFavorite={isFavorite}
            />
          )}
        </AuthPromptContext>
      </JotaiProvider>
    </QueryClientProvider>,
  );

  return {
    user: userEvent.setup(),
    queryClient,
    openAuthPrompt,
  };
};

beforeEach(() => {
  useAuth.mockReset().mockReturnValue({ isAuthenticated: true });
  vi.mocked(setFavoriteForCurrentUserAction).mockReset();
});

describe('ScenarioFavoriteButton', () => {
  it(
    'シナリオ名でボタンを識別でき、お気に入りかどうかを aria-pressed で伝える',
    {
      meta: { criteria: ['scenarios.browse.a11y.favorite-name'] },
    },
    () => {
      setup(false);
      setup(true);

      const [off, on] = screen.getAllByRole('button', { name: buttonName });
      expect(off).toHaveAttribute('aria-pressed', 'false');
      expect(on).toHaveAttribute('aria-pressed', 'true');
    },
  );

  it('保存だけを待ち、一覧の再取得が終わる前に操作できる', async () => {
    const request = Promise.withResolvers<Result<void, SaveFailure>>();
    const refetch = Promise.withResolvers<void>();
    vi.mocked(setFavoriteForCurrentUserAction).mockReturnValueOnce(
      request.promise,
    );
    const { user, queryClient } = setup(false, vi.fn<LoadListPage>());
    queryClient.setQueryData<InfiniteData<SearchResult, number>>(otherListKey, {
      pages: [secondPage],
      pageParams: [0],
    });
    const invalidateQueries = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockReturnValueOnce(refetch.promise);

    const button = screen.getByRole('button', {
      name: buttonName,
      pressed: false,
    });
    await user.click(button);
    expect(button).toHaveAccessibleName(buttonName);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(setFavoriteForCurrentUserAction).toHaveBeenCalledExactlyOnceWith(
      scenarioId,
      true,
    );
    expect(invalidateQueries).not.toHaveBeenCalled();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(queryClient.getQueryData(listOptions.queryKey)).toEqual(cachedList);

    await act(async () => request.resolve(ok(undefined)));
    expect(invalidateQueries).toHaveBeenCalledExactlyOnceWith(
      { queryKey: scenarioListKeys.all },
      { throwOnError: true },
    );
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-disabled', 'false');
      expect(button).toHaveAttribute('aria-busy', 'false');
      expect(button).toHaveAttribute('aria-pressed', 'true');
    });
    const updatedPage = {
      ...secondPage,
      scenarios: [{ ...scenario, isFavorite: true }],
    };
    expect(queryClient.getQueryData(listOptions.queryKey)).toEqual({
      ...cachedList,
      pages: [firstPage, updatedPage],
    });
    expect(queryClient.getQueryData(otherListKey)).toEqual({
      pages: [updatedPage],
      pageParams: [0],
    });
    await act(async () => refetch.resolve());
  });

  it('未ログインの場合は保存せずログインの案内を開く', async () => {
    useAuth.mockReturnValue({ isAuthenticated: false });
    const { user, openAuthPrompt } = setup();
    const button = screen.getByRole('button', {
      name: buttonName,
      pressed: false,
    });

    await user.click(button);

    expect(openAuthPrompt).toHaveBeenCalledExactlyOnceWith({
      message: 'お気に入りに追加するにはログインが必要です。',
    });
    expect(setFavoriteForCurrentUserAction).not.toHaveBeenCalled();
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it(
    '応答を受け取れないと、押下状態を戻し、読み込み直して確かめる案内を出す',
    { meta: { criteria: ['scenarios.browse.favorite.card-toggle#remove'] } },
    async () => {
      const request = Promise.withResolvers<Result<void, SaveFailure>>();
      vi.mocked(setFavoriteForCurrentUserAction).mockReturnValueOnce(
        request.promise,
      );
      const { user } = setup(true);
      const button = screen.getByRole('button', {
        name: buttonName,
        pressed: true,
      });

      await user.click(button);
      expect(button).toHaveAttribute('aria-pressed', 'false');
      await act(async () => request.reject(new Error('fetch failed')));

      expect(await screen.findByText(UNKNOWN_SAVE_OUTCOME)).toBeVisible();
      expect(setFavoriteForCurrentUserAction).toHaveBeenCalledExactlyOnceWith(
        scenarioId,
        false,
      );
      expect(button).toHaveAccessibleName(buttonName);
      expect(button).toHaveAttribute('aria-pressed', 'true');
    },
  );

  it('一覧の再取得に失敗しても、保存した表示とキャッシュを保持する', async () => {
    vi.mocked(setFavoriteForCurrentUserAction).mockResolvedValueOnce(
      ok(undefined),
    );
    const logger = getAppLogger(['app', 'scenarios']);
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    const refetchError = new Error('一覧の再取得に失敗');
    const refetch = vi.fn(async () => {
      throw refetchError;
    });
    const { user, queryClient } = setup(false, refetch);

    try {
      const button = screen.getByRole('button', { name: buttonName });
      await user.click(button);

      await waitFor(() =>
        expect(warn).toHaveBeenCalledExactlyOnceWith(
          expect.any(Array),
          refetchError,
        ),
      );
      await waitFor(() => {
        expect(button).toHaveAttribute('aria-busy', 'false');
        expect(button).toHaveAttribute('aria-pressed', 'true');
      });
      expect(refetch).toHaveBeenCalledTimes(1);
      const data = queryClient.getQueryData(listOptions.queryKey);
      expect(data).toMatchObject({
        pages: [firstPage, { scenarios: [{ scenarioId, isFavorite: true }] }],
        pageParams: cachedList.pageParams,
      });
      expect(screen.queryByText(saveErrorMessage)).not.toBeInTheDocument();
    } finally {
      warn.mockRestore();
    }
  });
});
