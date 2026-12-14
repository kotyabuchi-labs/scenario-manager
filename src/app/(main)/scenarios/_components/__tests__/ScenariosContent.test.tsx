// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { scenarioListKeys } from '../../listQuery';
import { isScenarioDetailRoute } from '../../routePaths';
import { DEFAULT_FILTER } from '../../searchParams';
import { createScenario, systems, tags } from '../ScenarioListPanel/fixtures';
import { ScenariosContent } from '../ScenariosContent';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { TwoPaneStateProvider } from '@/components/blocks/TwoPaneLayout';

import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type { Mock } from 'vitest';
import type { SearchResult } from '../../interface';

vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
}));
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));

const FIRST_SCENARIO_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const SECOND_SCENARIO_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAW';

const result = (name: string, totalCount = 1): SearchResult => ({
  scenarios: [createScenario({ scenarioId: name, name })],
  totalCount,
  categoryCounts: { all: totalCount, fav: null, played: null, unplayed: null },
});

const originalScrollTo = Element.prototype.scrollTo;

beforeEach(() => {
  window.history.replaceState(window.history.state, '', '/scenarios');
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(() => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    })),
  );
  vi.stubGlobal(
    'matchMedia',
    vi.fn((media: string) => ({
      media,
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  Element.prototype.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  Element.prototype.scrollTo = originalScrollTo;
  vi.unstubAllGlobals();
});

type SetupOptions = {
  fetcher?: Mock<typeof fetch>;
  withBrowserHistory?: boolean;
  cacheInitialPage?: boolean;
  width?: number | null;
  staleTime?: number;
};

const setup = ({
  fetcher = vi.fn<typeof fetch>(),
  withBrowserHistory = false,
  cacheInitialPage = true,
  width = null,
  staleTime,
}: SetupOptions = {}) => {
  vi.stubGlobal('fetch', fetcher);
  const queryClient = createTestQueryClient();
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const wrapper = createQueryTestWrapper({ queryClient, onUrlUpdate });
  if (cacheInitialPage) {
    queryClient.setQueryData(
      scenarioListKeys.list(null, DEFAULT_FILTER, 'newest'),
      { pages: [result('初期表示', 2)], pageParams: [0] },
    );
  }
  if (typeof staleTime === 'number') {
    queryClient.setQueryDefaults(scenarioListKeys.all, { staleTime });
  }
  const shell =
    typeof width === 'number' ? document.createElement('div') : null;
  if (shell && typeof width === 'number') {
    vi.spyOn(shell, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, width, 0),
    );
  }
  const shellRef = { current: shell };
  const content = () => {
    const list = (
      <TwoPaneStateProvider
        isDetailRoute={isScenarioDetailRoute(window.location.pathname)}
        shellRef={shellRef}
      >
        <ScenariosContent systems={systems} tags={tags} />
      </TwoPaneStateProvider>
    );
    return withBrowserHistory ? <NuqsAdapter>{list}</NuqsAdapter> : list;
  };
  const { rerender } = render(content(), { wrapper });

  return {
    fetcher,
    onUrlUpdate,
    queryClient,
    rerenderForCurrentPath: () => rerender(content()),
    user: userEvent.setup(),
  };
};

const searchBox = () =>
  screen.getByRole('combobox', { name: 'フリーワード検索' });

describe('ScenariosContent', () => {
  it.each([
    { label: '未計測', width: null },
    { label: '狭い', width: 600 },
  ])('詳細ルートで一覧が非表示のとき（$label）は取得しない', ({ width }) => {
    window.history.replaceState({}, '', `/scenarios/${FIRST_SCENARIO_ID}`);
    const { fetcher, queryClient } = setup({ cacheInitialPage: false, width });

    expect(
      queryClient.getQueryState(
        scenarioListKeys.list(null, DEFAULT_FILTER, 'newest'),
      )?.fetchStatus,
    ).toBe('idle');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('一覧ルートでは幅の計測前から一覧を取得する', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result('取得したシナリオ')));
    setup({ fetcher, cacheInitialPage: false });

    await screen.findByText('取得したシナリオ');
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      '/api/scenarios/search?limit=20&offset=0',
      { signal: expect.any(AbortSignal) },
    );
  });

  it('広い画面の詳細ルートで一覧を取得し、同じ条件で別の詳細へ移っても再取得しない', async () => {
    const search = '?q=%E6%B8%AF%E7%94%BA&sort=oldest';
    window.history.replaceState(
      {},
      '',
      `/scenarios/${FIRST_SCENARIO_ID}${search}`,
    );
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
      Response.json({
        ...result('港町の結果', 2),
        scenarios: [
          createScenario({
            scenarioId: FIRST_SCENARIO_ID,
            name: '港町の一件目',
          }),
          createScenario({
            scenarioId: SECOND_SCENARIO_ID,
            name: '港町の二件目',
          }),
        ],
      }),
    );
    const { rerenderForCurrentPath } = setup({
      fetcher,
      withBrowserHistory: true,
      cacheInitialPage: false,
      width: 1200,
      staleTime: 0,
    });

    const first = await screen.findByRole('link', { name: /港町の一件目/ });
    const second = screen.getByRole('link', { name: /港町の二件目/ });
    expect(first).toHaveAttribute('aria-current', 'page');
    const nextPath = `/scenarios/${SECOND_SCENARIO_ID}${search}`;
    expect(second).toHaveAttribute('href', nextPath);
    act(() => {
      window.history.replaceState(window.history.state, '', nextPath);
      window.dispatchEvent(new PopStateEvent('popstate'));
      rerenderForCurrentPath();
    });

    expect(screen.getByRole('link', { name: /港町の二件目/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      `/api/scenarios/search${search}&limit=20&offset=0`,
      { signal: expect.any(AbortSignal) },
    );
  });

  it('キーワードは Enter で確定すると1回だけ取得し、shallow で URL に書く', async () => {
    const { fetcher, onUrlUpdate, user } = setup();
    fetcher.mockResolvedValueOnce(Response.json(result('港町の結果')));

    await user.type(searchBox(), '港町');
    expect(fetcher).not.toHaveBeenCalled();
    expect(onUrlUpdate).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');

    await screen.findByText('港町の結果');
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.get('q')).toBe('港町');
    expect(onUrlUpdate.mock.calls[0]?.[0].options.shallow).toBe(true);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      '/api/scenarios/search?q=%E6%B8%AF%E7%94%BA&limit=20&offset=0',
      { signal: expect.any(AbortSignal) },
    );
  });

  it('確定で始めた取得中に URL が同じキーになっても再取得しない', async () => {
    const { fetcher, onUrlUpdate, queryClient, user } = setup();
    const request = Promise.withResolvers<Response>();
    const queryKey = scenarioListKeys.list(
      null,
      { ...DEFAULT_FILTER, q: '港町' },
      'newest',
    );
    const query = () => queryClient.getQueryCache().find({ queryKey });
    let observersAtFetchStart: number | undefined;
    fetcher.mockImplementationOnce(() => {
      observersAtFetchStart = query()?.getObserversCount();
      return request.promise;
    });

    await user.type(searchBox(), '港町{Enter}');

    await waitFor(() => expect(query()?.getObserversCount()).toBe(1));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.get('q')).toBe('港町');
    expect(observersAtFetchStart).toBe(0);
    expect(query()?.state.fetchStatus).toBe('fetching');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(screen.getByText('初期表示')).toBeVisible();
    expect(screen.getByText('検索中')).toBeVisible();

    await act(async () => request.resolve(Response.json(result('港町の結果'))));
    await screen.findByText('港町の結果');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('URL の条件変更で1回だけ取得し、取得済みの条件に戻すとキャッシュを使う', async ({
    onTestFinished,
  }) => {
    const originalUrl = window.location.href;
    onTestFinished(() => {
      window.history.replaceState(window.history.state, '', originalUrl);
    });
    // 履歴移動と同じ順序で URL を変えてから nuqs に通知する。
    const replaceUrl = (search: string) => {
      act(() => {
        window.history.replaceState(window.history.state, '', search);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    };
    replaceUrl('?q=港町');
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result('港町の結果')))
      .mockResolvedValueOnce(Response.json(result('森の結果')));
    const { queryClient } = setup({
      fetcher,
      withBrowserHistory: true,
      cacheInitialPage: false,
    });
    const prefetch = vi.spyOn(queryClient, 'prefetchInfiniteQuery');

    await screen.findByText('港町の結果');
    expect(fetcher).toHaveBeenCalledTimes(1);

    replaceUrl('?q=森');

    await screen.findByText('森の結果');
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenLastCalledWith(
      '/api/scenarios/search?q=%E6%A3%AE&limit=20&offset=0',
      { signal: expect.any(AbortSignal) },
    );

    replaceUrl('?q=港町');

    await screen.findByText('港町の結果');
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(prefetch).not.toHaveBeenCalled();
  });

  it('並び替えも取得を1回だけ始め、shallow で URL に書く', async () => {
    const { fetcher, onUrlUpdate, queryClient, user } = setup();
    const prefetch = vi.spyOn(queryClient, 'prefetchInfiniteQuery');
    fetcher.mockResolvedValueOnce(Response.json(result('古い順の結果')));

    await user.click(screen.getByRole('combobox', { name: '並び替え' }));
    await user.click(await screen.findByRole('option', { name: '古い順' }));

    await screen.findByText('古い順の結果');
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    const update = onUrlUpdate.mock.calls[0]?.[0];
    expect(update?.searchParams.get('sort')).toBe('oldest');
    expect(update?.options.shallow).toBe(true);
    expect(prefetch).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      '/api/scenarios/search?sort=oldest&limit=20&offset=0',
      { signal: expect.any(AbortSignal) },
    );
  });

  it('追加取得に失敗しても先頭ページを表示し、同じ追加ページを再試行する', async () => {
    const { fetcher, user } = setup();
    fetcher
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(Response.json(result('追加表示', 2)));

    await user.click(screen.getByRole('button', { name: 'もっと見る' }));
    const retry = await screen.findByRole('button', { name: '再試行' });
    expect(screen.getByText('初期表示')).toBeVisible();

    await user.click(retry);
    await screen.findByText('追加表示');
    expect(screen.getByText('初期表示')).toBeVisible();
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/api/scenarios/search?limit=20&offset=20',
      '/api/scenarios/search?limit=20&offset=20',
    ]);
  });
});
