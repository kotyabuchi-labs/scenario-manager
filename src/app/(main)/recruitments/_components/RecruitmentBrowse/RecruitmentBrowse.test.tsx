import '@testing-library/jest-dom/vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { usePathname } from 'next/navigation';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RecruitmentBrowse } from './RecruitmentBrowse';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import {
  createPublicSession,
  createScenarioSystem,
} from '@/app/(main)/sessions/__mocks__/sessionMocks';
import {
  buildApiQueryString,
  buildPublicListUrl,
  markSessionListsDirty,
  sessionListKeys,
} from '@/app/(main)/sessions/listQueries';
import { DEFAULT_PUBLIC_PHASES } from '@/app/(main)/sessions/searchParams';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';
import { getQueryClient } from '@/lib/queryClient';
import { SEARCH_QUERY_TOO_LONG_MESSAGE } from '@/lib/searchQueryLength';

import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type { PublicSearchResult } from '@/app/(main)/sessions/interface';

vi.mock('@/lib/queryClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/queryClient')>()),
  getQueryClient: vi.fn(),
}));

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: vi.fn(() => '/recruitments'),
}));

afterEach(() => {
  cleanup();
  vi.mocked(usePathname).mockReturnValue('/recruitments');
});

const result = (sessionName: string): PublicSearchResult => ({
  sessions: [createPublicSession({ sessionName })],
  totalCount: 1,
});

// 選ぶだけで URL の長さの上限を超える
const systems = [
  createScenarioSystem({ systemId: 'x'.repeat(8000), name: '長い条件' }),
];

const setup = (firstPage = result('最初の募集')) => {
  const queryClient = createTestQueryClient();
  vi.mocked(getQueryClient).mockReturnValue(queryClient);
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const fetcher = vi.fn<typeof fetch>();
  const user = userEvent.setup();

  queryClient.setQueryData(
    sessionListKeys.public(
      null,
      buildApiQueryString(
        { systems: [], phases: DEFAULT_PUBLIC_PHASES },
        'date_asc',
      ),
    ),
    { pages: [firstPage], pageParams: [0] },
  );
  const { container, unmount } = render(
    <RecruitmentBrowse systems={systems} fetcher={fetcher} />,
    { wrapper: createQueryTestWrapper({ queryClient, onUrlUpdate }) },
  );

  const search = async (keyword: string) => {
    const input = screen.getByRole('searchbox', { name: 'キーワード' });
    await user.clear(input);
    await user.type(input, keyword);
    await user.keyboard('{Enter}');
  };
  // Ark の Combobox は読み上げ用の role="alert" を body 直下に足すので、画面の中だけを探す
  const view = within(container);
  return { fetcher, onUrlUpdate, queryClient, search, unmount, user, view };
};

const INVALID_SEARCH_GUIDE =
  'この検索条件では一覧を表示できません。キーワード（200文字以内）や開催日などの条件を見直してください。';

/** 受け付けられない条件の URL と、誤りを知らせる欄 */
const invalidSearches = [
  {
    searchParams: `?q=${'あ'.repeat(201)}`,
    field: 'キーワード',
    error: 'キーワードは200文字以内で入力してください',
  },
  {
    searchParams: '?dateFrom=2026-12-20&dateTo=2026-12-10',
    field: '開催日',
    error: '開催日の範囲が正しくありません',
  },
] as const;

const renderInvalidSearch = ({
  isDetailOpen,
  searchParams,
}: {
  isDetailOpen: boolean;
  searchParams: string;
}) => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      Response.json({ error: '検索条件が正しくありません' }, { status: 400 }),
    );
  render(
    <TwoPaneStateContext.Provider
      value={{ isDetailOpen, isListVisible: true, openedInApp: false }}
    >
      <RecruitmentBrowse systems={[]} fetcher={fetcher} />
    </TwoPaneStateContext.Provider>,
    {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams,
      }),
    },
  );
  return userEvent.setup();
};

/** 条件の見直しを促し、再試行・募集なし・0件を出さない */
const expectInvalidSearchGuide = async () => {
  expect(await screen.findByText(INVALID_SEARCH_GUIDE)).toHaveRole('alert');
  expect(
    screen.queryByRole('button', { name: '再試行' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText('条件に合う募集はありません'),
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/\d+件/)).not.toBeInTheDocument();
  expect(document.body).not.toHaveTextContent(/(?<!\d)0件/);
};

/** 誤っている欄にだけエラーが出る */
const expectInvalidField = async (
  scope: Pick<typeof screen, 'getByRole'>,
  { field, error }: (typeof invalidSearches)[number],
) => {
  const keyword = () => scope.getByRole('searchbox', { name: 'キーワード' });
  const dates = () => scope.getByRole('group', { name: '開催日' });
  if (field === 'キーワード') {
    await waitFor(() => expect(keyword()).toHaveAccessibleDescription(error));
    expect(within(dates()).queryByRole('alert')).not.toBeInTheDocument();
    return;
  }
  expect(await within(dates()).findByRole('alert')).toHaveTextContent(error);
  expect(keyword()).toHaveAccessibleDescription('');
};

// Ark UI の絞り込みパネルを jsdom で描画して操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

describe('募集一覧', () => {
  it('初期結果がない場合に URL の条件で最初のページを1回だけ取得する', async () => {
    const queryClient = createTestQueryClient();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result('港町の募集')));

    render(<RecruitmentBrowse systems={[]} fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient,
        searchParams: '?q=港町&publicSort=created_desc',
      }),
    });

    expect(await screen.findByText('港町の募集')).toBeVisible();
    expect(screen.getByText('1件')).toHaveAttribute('aria-live', 'polite');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      buildPublicListUrl(
        buildApiQueryString(
          { systems: [], phases: DEFAULT_PUBLIC_PHASES, q: '港町' },
          'created_desc',
        ),
        0,
      ),
    );
  });

  it(
    '未ログインの一覧には「フォロー中の主催者」を出さず、その条件が付いた URL でも絞らずに取得する',
    { meta: { criteria: ['users.follow.recruitments.filter-guest'] } },
    async () => {
      const urlFor = async (viewerId: string | null) => {
        const fetcher = vi
          .fn<typeof fetch>()
          .mockResolvedValue(Response.json(result('港町の募集')));
        render(
          <RecruitmentBrowse
            systems={[]}
            viewerId={viewerId}
            fetcher={fetcher}
          />,
          {
            wrapper: createQueryTestWrapper({
              queryClient: createTestQueryClient(),
              searchParams: '?following=true',
            }),
          },
        );
        expect(await screen.findByText('港町の募集')).toBeVisible();
        return String(fetcher.mock.calls[0]?.[0]);
      };

      expect(await urlFor(null)).not.toContain('following');
      expect(
        screen.queryByRole('checkbox', { name: 'フォロー中の主催者' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /フォロー中の主催者/ }),
      ).not.toBeInTheDocument();

      cleanup();
      expect(await urlFor('viewer')).toContain('following=true');
      expect(
        screen.getByRole('checkbox', { name: 'フォロー中の主催者' }),
      ).toBeChecked();
    },
  );

  it('最初の取得中は空状態を表示せず、0件と分かってから表示する', async () => {
    const queryClient = createTestQueryClient();
    const request = Promise.withResolvers<Response>();
    const fetcher = vi.fn<typeof fetch>(() => request.promise);

    render(<RecruitmentBrowse systems={[]} fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({ queryClient }),
    });

    const emptyMessage = '条件に合う募集はありません';
    const loading = screen.getByRole('status', { name: '募集を読み込み中' });
    expect(loading).toBeVisible();
    expect(loading).not.toHaveAttribute('aria-busy');
    const cards = within(loading).getAllByRole('article', { hidden: true });
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(card).toHaveAttribute('aria-hidden', 'true');
    }
    expect(within(loading).queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();

    await act(async () =>
      request.resolve(Response.json({ sessions: [], totalCount: 0 })),
    );
    expect(await screen.findByText(emptyMessage)).toBeVisible();
    expect(screen.getByText('0件')).toHaveAttribute('aria-live', 'polite');
    expect(
      screen.queryByRole('status', { name: '募集を読み込み中' }),
    ).not.toBeInTheDocument();
  });

  it('詳細ルートで一覧が表示されると取得し、開いている募集を選択中にする', async () => {
    const queryClient = createTestQueryClient();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result('港町の募集')));
    vi.mocked(usePathname).mockReturnValue(
      `/recruitments/${createPublicSession().gameSessionId}`,
    );
    const view = (isListVisible: boolean) => (
      <TwoPaneStateContext.Provider
        value={{ isDetailOpen: true, isListVisible, openedInApp: false }}
      >
        <RecruitmentBrowse systems={[]} fetcher={fetcher} />
      </TwoPaneStateContext.Provider>
    );

    const { rerender } = render(view(false), {
      wrapper: createQueryTestWrapper({ queryClient }),
    });
    expect(
      screen.queryByRole('navigation', { name: '募集' }),
    ).not.toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();

    rerender(view(true));
    const nav = within(screen.getByRole('navigation', { name: '募集' }));
    expect(nav.getByRole('heading', { level: 2, name: '募集' })).toBeVisible();
    expect(
      await nav.findByRole('link', { name: /港町の募集/ }),
    ).toHaveAttribute('aria-current', 'page');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('詳細の開閉に合わせて一覧の表示を切り替え、取得済みの検索結果を使う', async () => {
    const queryClient = createTestQueryClient();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result('港町の募集')));
    const view = (isDetailOpen: boolean) => (
      <TwoPaneStateContext.Provider
        value={{ isDetailOpen, isListVisible: true, openedInApp: isDetailOpen }}
      >
        <RecruitmentBrowse systems={[]} fetcher={fetcher} />
      </TwoPaneStateContext.Provider>
    );

    const { rerender } = render(view(false), {
      wrapper: createQueryTestWrapper({ queryClient, searchParams: '?q=港町' }),
    });
    expect(
      await screen.findByRole('link', { name: '港町の募集' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('navigation', { name: '募集' }),
    ).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);

    vi.mocked(usePathname).mockReturnValue(
      `/recruitments/${createPublicSession().gameSessionId}`,
    );
    rerender(view(true));
    const nav = within(screen.getByRole('navigation', { name: '募集' }));
    expect(nav.getByRole('link', { name: /港町の募集/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(nav.getByText('募集中・準備中 / 港町 / 開催日順')).toBeVisible();
    expect(nav.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      `/recruitments?q=${encodeURIComponent('港町')}`,
    );
    expect(fetcher).toHaveBeenCalledTimes(1);

    vi.mocked(usePathname).mockReturnValue('/recruitments');
    rerender(view(false));
    expect(
      screen.queryByRole('navigation', { name: '募集' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '港町の募集' })).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('狭い一覧では絞り込みを1つだけマウントし、画面が広がるとシートを閉じる', async () => {
    const queryClient = createTestQueryClient();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result('港町の募集')));
    const user = userEvent.setup();
    const view = (isWide: boolean) => (
      <TwoPaneStateContext.Provider
        value={{
          isDetailOpen: false,
          isListVisible: true,
          openedInApp: false,
          isWide,
        }}
      >
        <RecruitmentBrowse systems={[]} fetcher={fetcher} />
      </TwoPaneStateContext.Provider>
    );

    const { rerender } = render(view(false), {
      wrapper: createQueryTestWrapper({ queryClient }),
    });
    expect(
      screen.queryByRole('searchbox', { hidden: true }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '絞り込み' }));
    const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
    expect(screen.getAllByRole('searchbox', { hidden: true })).toHaveLength(1);
    expect(
      within(dialog).getByRole('searchbox', { name: 'キーワード' }),
    ).toBeVisible();

    rerender(view(true));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.getByRole('searchbox', { name: 'キーワード' })).toBeVisible();

    rerender(view(false));
    expect(
      screen.queryByRole('dialog', { name: '絞り込み' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '絞り込み' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('URL が長すぎる条件では取得せず、URLと結果を保つ', async () => {
    const { fetcher, onUrlUpdate, search, user, view } = setup();
    const system = screen.getByRole('button', { name: '長い条件' });
    await user.click(system);

    const firstAlert = await view.findByRole('alert');
    expect(firstAlert).toHaveTextContent(SEARCH_QUERY_TOO_LONG_MESSAGE);
    expect(system).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('最初の募集')).toBeVisible();
    expect(screen.getByRole('link', { name: /最初の募集/ })).toHaveAttribute(
      'href',
      `/recruitments/${createPublicSession().gameSessionId}`,
    );

    await user.click(system);
    await waitFor(() => expect(firstAlert).not.toBeInTheDocument());
    expect(view.getByRole('alert')).toHaveTextContent(
      SEARCH_QUERY_TOO_LONG_MESSAGE,
    );
    expect(fetcher).not.toHaveBeenCalled();
    expect(onUrlUpdate).not.toHaveBeenCalled();

    fetcher.mockResolvedValueOnce(Response.json(result('港町の募集')));
    await search('港町');

    expect(await screen.findByText('港町の募集')).toBeVisible();
    expect(view.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
  });

  it(
    '201文字以上のキーワードで Enter を押すと、欄にエラーを出し、URLと結果を保つ',
    { meta: { criteria: ['recruitments.list.validation.keyword-too-long'] } },
    async () => {
      const { fetcher, onUrlUpdate, search, user } = setup();
      const input = screen.getByRole('searchbox', { name: 'キーワード' });
      fireEvent.change(input, { target: { value: 'あ'.repeat(201) } });
      await user.type(input, '{Enter}');

      await waitFor(() =>
        expect(input).toHaveAccessibleDescription(
          'キーワードは200文字以内で入力してください',
        ),
      );
      expect(input).toBeInvalid();
      expect(input).toHaveValue('あ'.repeat(201));
      expect(screen.getByText('最初の募集')).toBeVisible();
      expect(fetcher).not.toHaveBeenCalled();
      expect(onUrlUpdate).not.toHaveBeenCalled();

      // 短くするとエラーが消え、検索できる
      fetcher.mockResolvedValueOnce(Response.json(result('港町の募集')));
      await search('港町');
      expect(await screen.findByText('港町の募集')).toBeVisible();
      expect(input).toBeValid();
    },
  );

  it('検索の確定で先に取得を1回だけ始め、shallow で URL に書く', async () => {
    const { fetcher, onUrlUpdate, queryClient, search } = setup();
    const request = Promise.withResolvers<Response>();
    const queryKey = sessionListKeys.public(
      null,
      buildApiQueryString(
        { systems: [], phases: DEFAULT_PUBLIC_PHASES, q: '港町' },
        'date_asc',
      ),
    );
    const pendingQuery = () => queryClient.getQueryCache().find({ queryKey });
    let observersAtFetchStart: number | undefined;
    fetcher.mockImplementationOnce(() => {
      observersAtFetchStart = pendingQuery()?.getObserversCount();
      return request.promise;
    });

    await search('港町');

    await waitFor(() => expect(pendingQuery()?.getObserversCount()).toBe(1));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    const update = onUrlUpdate.mock.lastCall?.[0];
    expect(update?.searchParams.get('q')).toBe('港町');
    expect(update?.options.shallow).toBe(true);
    expect(observersAtFetchStart).toBe(0);
    expect(pendingQuery()?.state.fetchStatus).toBe('fetching');
    expect(fetcher).toHaveBeenCalledTimes(1);
    const card = screen.getByRole('article');
    expect(
      within(card).getByRole('link', { name: '最初の募集' }),
    ).toBeVisible();
    expect(card.parentElement).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.queryByRole('status', { name: '募集を読み込み中' }),
    ).not.toBeInTheDocument();

    await act(async () => request.resolve(Response.json(result('港町の募集'))));
    expect(await screen.findByText('港町の募集')).toBeVisible();
    expect(screen.getByRole('article').parentElement).toHaveAttribute(
      'aria-busy',
      'false',
    );
    const link = screen.getByRole('link', { name: /港町の募集/ });
    const href = link.getAttribute('href');
    const detailUrl = new URL(href ?? '', 'https://example.test');
    expect(detailUrl.pathname).toBe(
      `/recruitments/${createPublicSession().gameSessionId}`,
    );
    expect(detailUrl.searchParams.get('q')).toBe('港町');
    expect(detailUrl.searchParams.has('returnTo')).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('取得済みの検索条件に戻すと再取得しない', async () => {
    const { fetcher, onUrlUpdate, search } = setup();
    fetcher
      .mockResolvedValueOnce(Response.json(result('港町の募集')))
      .mockResolvedValueOnce(Response.json(result('森の募集')));

    await search('港町');
    expect(await screen.findByText('港町の募集')).toBeVisible();
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));

    await search('森');
    expect(await screen.findByText('森の募集')).toBeVisible();
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(2));

    await search('港町');
    expect(await screen.findByText('港町の募集')).toBeVisible();
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(3));
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('q')).toBe('港町');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('markSessionListsDirty を呼ぶと表示中の募集を再取得する', async () => {
    const { fetcher } = setup();
    fetcher.mockResolvedValueOnce(Response.json(result('更新後の募集')));
    expect(screen.getByText('最初の募集')).toBeVisible();
    expect(fetcher).not.toHaveBeenCalled();

    await act(async () => markSessionListsDirty());

    expect(await screen.findByText('更新後の募集')).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('並び替えを切り替えると選んだ順で取得し、URL に反映する', async () => {
    const { fetcher, onUrlUpdate, user } = setup();
    const searchParams = () => onUrlUpdate.mock.lastCall?.[0].searchParams;
    fetcher
      .mockResolvedValueOnce(Response.json(result('新着の募集')))
      .mockResolvedValueOnce(Response.json(result('残り席の多い募集')));
    const sort = within(screen.getByRole('radiogroup', { name: '並び替え' }));
    const dateOrder = sort.getByRole('radio', { name: '開催日順' });
    const newest = sort.getByRole('radio', { name: '新着順' });
    const seats = sort.getByRole('radio', { name: '残り席順' });
    expect(dateOrder).toBeChecked();

    await user.click(newest);
    expect(
      await screen.findByRole('link', { name: '新着の募集' }),
    ).toBeVisible();
    expect(newest).toBeChecked();
    await waitFor(() =>
      expect(searchParams()?.get('publicSort')).toBe('created_desc'),
    );
    expect(fetcher.mock.calls[0]?.[0]).toContain('sort=created_desc');

    await user.click(seats);
    expect(
      await screen.findByRole('link', { name: '残り席の多い募集' }),
    ).toBeVisible();
    expect(seats).toBeChecked();
    await waitFor(() =>
      expect(searchParams()?.get('publicSort')).toBe('seats_desc'),
    );
    expect(fetcher.mock.calls[1]?.[0]).toContain('sort=seats_desc');

    await user.click(dateOrder);
    expect(
      await screen.findByRole('link', { name: '最初の募集' }),
    ).toBeVisible();
    expect(dateOrder).toBeChecked();
    await waitFor(() => expect(searchParams()?.has('publicSort')).toBe(false));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('条件のチップを押すと、その条件だけをフォームと URL から外す', async () => {
    const queryClient = createTestQueryClient();
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const user = userEvent.setup();
    const system = createScenarioSystem();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result('港町の募集')))
      .mockResolvedValueOnce(Response.json(result('システムの募集')));

    render(<RecruitmentBrowse systems={[system]} fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient,
        searchParams: `?q=港町&systems=${system.systemId}`,
        onUrlUpdate,
      }),
    });
    expect(
      await screen.findByRole('link', { name: '港町の募集' }),
    ).toBeVisible();
    const chip = screen.getByRole('button', {
      name: '港町の条件を外す',
    });
    await user.click(chip);

    expect(
      await screen.findByRole('link', { name: 'システムの募集' }),
    ).toBeVisible();
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
    const params = onUrlUpdate.mock.lastCall?.[0].searchParams;
    expect(params?.has('q')).toBe(false);
    expect(params?.get('systems')).toBe(system.systemId);
    expect(chip).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: `${system.name}の条件を外す` }),
    ).toBeVisible();
    expect(screen.getByRole('searchbox', { name: 'キーワード' })).toHaveValue(
      '',
    );
  });

  it(
    '日程が未定で外れた募集があるときだけ、その件数を1つ出す',
    { meta: { criteria: ['recruitments.list.undated-count'] } },
    () => {
      for (const [undatedCount, shown] of [
        [3, 1],
        [0, 0],
        [undefined, 0],
      ] as const) {
        const { unmount } = setup({
          ...result('最初の募集'),
          ...(undatedCount === undefined ? {} : { undatedCount }),
        });
        expect(
          screen.queryAllByText(/^日程が未定の募集\d+件は表示されていません$/),
        ).toHaveLength(shown);
        if (shown === 1)
          expect(
            screen.getByText('日程が未定の募集3件は表示されていません'),
          ).toBeVisible();
        unmount();
      }
    },
  );

  it('もっと見るで次のページを読み込み、最後まで表示するとボタンを消す', async () => {
    const request = Promise.withResolvers<Response>();
    const { fetcher, user } = setup({ ...result('最初の募集'), totalCount: 2 });
    fetcher.mockImplementationOnce(() => request.promise);
    const nextSession = createPublicSession({
      gameSessionId: '01HSESSION0000000000000002',
      sessionName: '次の募集',
    });
    const loadMore = screen.getByRole('button', { name: 'もっと見る' });
    expect(screen.getByText('2件')).toHaveAttribute('aria-live', 'polite');
    await user.click(loadMore);
    expect(
      await screen.findByRole('button', { name: '読み込み中…' }),
    ).toBeDisabled();
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('offset=20'),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    const nextPage = Response.json({ sessions: [nextSession], totalCount: 2 });
    await act(async () => request.resolve(nextPage));
    expect(await screen.findByRole('link', { name: '次の募集' })).toBeVisible();
    expect(screen.getByRole('link', { name: '最初の募集' })).toBeVisible();
    expect(loadMore).not.toBeInTheDocument();
  });

  it(
    '一覧でも詳細の左の一覧でも、取得に失敗すると、検索条件を保ったまま再試行でき、成功すると一覧を表示する',
    { meta: { criteria: ['recruitments.error.search-retry'] } },
    async () => {
      for (const isDetailOpen of [false, true]) {
        const user = userEvent.setup();
        const fetcher = vi
          .fn<typeof fetch>()
          .mockResolvedValueOnce(new Response(null, { status: 503 }))
          .mockResolvedValueOnce(Response.json(result('再試行後の募集')));

        const { container } = render(
          <TwoPaneStateContext.Provider
            value={{ isDetailOpen, isListVisible: true, openedInApp: false }}
          >
            <RecruitmentBrowse systems={[]} fetcher={fetcher} />
          </TwoPaneStateContext.Provider>,
          {
            wrapper: createQueryTestWrapper({
              queryClient: createTestQueryClient(),
              searchParams: '?q=港町',
            }),
          },
        );
        // Ark の Combobox が body 直下に足す読み上げ用の role="alert" を除く
        const alert = await within(container).findByRole('alert');
        expect(alert).toHaveTextContent('募集の一覧を取得できませんでした');
        expect(
          screen.queryByText('条件に合う募集はありません'),
        ).not.toBeInTheDocument();
        expect(screen.queryByText(/\d+件/)).not.toBeInTheDocument();
        expect(container).not.toHaveTextContent(/(?<!\d)0件/);
        if (isDetailOpen)
          expect(
            screen.getByText('募集中・準備中 / 港町 / 開催日順'),
          ).toBeVisible();
        else
          expect(
            screen.getByRole('searchbox', { name: 'キーワード' }),
          ).toHaveValue('港町');

        await user.click(within(alert).getByRole('button', { name: '再試行' }));
        expect(
          await screen.findByRole('link', { name: /再試行後の募集/ }),
        ).toBeVisible();
        expect(alert).not.toBeInTheDocument();
        expect(fetcher).toHaveBeenCalledTimes(2);
        expect(fetcher.mock.calls[1]?.[0]).toBe(fetcher.mock.calls[0]?.[0]);
        cleanup();
      }
    },
  );

  it(
    '受け付けられない条件の URL で一覧を開くと、再試行ではなく条件の見直しを促す',
    { meta: { criteria: ['recruitments.error.search-invalid#list'] } },
    async () => {
      for (const search of invalidSearches) {
        renderInvalidSearch({
          isDetailOpen: false,
          searchParams: search.searchParams,
        });

        await expectInvalidSearchGuide();
        await expectInvalidField(screen, search);
        cleanup();
      }
    },
  );

  it(
    '受け付けられない条件の URL で詳細を開くと、左の一覧と絞り込みでも条件の見直しを促す',
    { meta: { criteria: ['recruitments.error.search-invalid#compact'] } },
    async () => {
      for (const search of invalidSearches) {
        const user = renderInvalidSearch({
          isDetailOpen: true,
          searchParams: search.searchParams,
        });

        await expectInvalidSearchGuide();

        await user.click(screen.getByRole('button', { name: /^絞り込み/ }));
        const filter = within(
          await screen.findByRole('dialog', { name: '絞り込み' }),
        );
        await expectInvalidField(filter, search);
        expect(
          filter.getByRole('button', { name: 'この条件で表示' }),
        ).toBeVisible();
        cleanup();
      }
    },
  );

  it('再試行の取得中は、ボタンを「再取得中...」にして案内を出したままにする', async () => {
    const user = userEvent.setup();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockReturnValueOnce(new Promise<Response>(() => {}));

    const { container } = render(
      <RecruitmentBrowse systems={[]} fetcher={fetcher} />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
        }),
      },
    );
    const alert = await within(container).findByRole('alert');
    await user.click(within(alert).getByRole('button', { name: '再試行' }));

    expect(
      await within(container).findByRole('button', { name: /再取得中/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('絞り込みボタンからシートを開き、件数ボタンで一覧に戻る', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: '絞り込み' }));
    const sheet = await screen.findByRole('dialog', { name: '絞り込み' });
    expect(
      within(sheet).getByRole('searchbox', { name: 'キーワード' }),
    ).toBeVisible();
    await user.click(within(sheet).getByRole('button', { name: '1件を表示' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: '絞り込み' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: '最初の募集' })).toBeVisible();
  });
});
