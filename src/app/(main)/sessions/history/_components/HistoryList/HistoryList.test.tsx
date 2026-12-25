// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMySession } from '../../../__mocks__/sessionMocks';
import { useHistoryFilters } from '../useHistoryFilters';
import { HistoryList } from './HistoryList';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';

import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type { HistoryListProps } from './HistoryList';

const result = {
  sessions: [
    createMySession({
      gameSessionId: 'harbor',
      sessionName: '港町のセッション',
      sessionPhase: 'COMPLETED',
      scheduleDate: '2026-11-21T15:00:00Z',
    }),
    createMySession({
      gameSessionId: 'library',
      sessionName: '図書館のセッション',
      sessionPhase: 'CANCELLED',
      scheduleDate: '2026-11-15',
    }),
    createMySession({
      gameSessionId: 'cafe',
      sessionName: '喫茶店のセッション',
      sessionPhase: 'COMPLETED',
      scheduleDate: '2026-10-31',
    }),
  ],
  totalCount: 3,
};
// 一覧だけを描くため、親（HistoryBrowse）の代わりに条件のフックを呼んで渡す。
const Subject = (props: Omit<HistoryListProps, 'historyFilters'>) => {
  const historyFilters = useHistoryFilters(props.viewerId, props.fetcher);
  return <HistoryList {...props} historyFilters={historyFilters} />;
};

const emptyResult = { sessions: [], totalCount: 0 };
const overview = {
  data: undefined,
  isLoading: false,
  isError: false,
  isFetching: false,
  isPlaceholderData: false,
  errorUpdateCount: 0,
  refetch: vi.fn<HistoryListProps['overview']['refetch']>(),
} satisfies HistoryListProps['overview'];

afterEach(cleanup);

describe('HistoryList', { timeout: 15_000 }, () => {
  it('URL の有効な条件で最初のページを1回だけ取得する', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result));

    render(
      <Subject viewerId="viewer" overview={overview} fetcher={fetcher} />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
          searchParams:
            '?roles=keeper,invalid&statuses=completed,invalid&historySystems=coc7&historySort=date_asc',
        }),
      },
    );

    expect(await screen.findByText('港町のセッション')).toBeVisible();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      '/api/sessions/history?sort=date_asc&roles=keeper&statuses=completed&systems=coc7&limit=20&offset=0',
    );
  });

  it('最初の取得中は空状態を表示せず、0件と分かってから履歴の空を表示する', async () => {
    const request = Promise.withResolvers<Response>();
    const fetcher = vi.fn<typeof fetch>(() => request.promise);

    render(
      <Subject viewerId="viewer" overview={overview} fetcher={fetcher} />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
        }),
      },
    );

    const emptyMessage = '参加履歴はまだありません';
    expect(
      screen.getByRole('status', { name: '履歴を読み込み中' }),
    ).toBeVisible();
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
    expect(
      screen.queryByText('条件に合うセッションはありません'),
    ).not.toBeInTheDocument();

    await act(async () => request.resolve(Response.json(emptyResult)));
    expect(await screen.findByText(emptyMessage)).toBeVisible();
    expect(
      screen.queryByRole('status', { name: '履歴を読み込み中' }),
    ).not.toBeInTheDocument();
  });

  it('条件に合う履歴が無いときは条件をクリアできる', async () => {
    const user = userEvent.setup();
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(emptyResult))
      .mockResolvedValueOnce(Response.json(result));

    render(
      <Subject viewerId="viewer" overview={overview} fetcher={fetcher} />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
          searchParams: '?roles=player&statuses=cancelled&historySystems=coc7',
          onUrlUpdate,
        }),
      },
    );

    expect(
      await screen.findByText('条件に合うセッションはありません'),
    ).toBeVisible();
    expect(
      screen.getByText('絞り込みを外すと、ほかの履歴も出ます'),
    ).toBeVisible();
    expect(
      screen.queryByText('参加履歴はまだありません'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '条件をクリア' }));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledOnce());
    const params = onUrlUpdate.mock.lastCall?.[0].searchParams;
    expect(params?.has('roles')).toBe(false);
    expect(params?.has('statuses')).toBe(false);
    expect(params?.has('historySystems')).toBe(false);
    expect(await screen.findByText('港町のセッション')).toBeVisible();
  });

  it('履歴を年月の見出しで分け、リンクに条件を引き継ぐ', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result));

    render(
      <Subject viewerId="viewer" overview={overview} fetcher={fetcher} />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
          searchParams: '?roles=keeper',
        }),
      },
    );

    const november = await screen.findByRole('region', { name: '2026年11月' });
    expect(
      within(november).getByRole('heading', { level: 2, name: '2026年11月' }),
    ).toBeVisible();
    expect(within(november).getAllByRole('link')).toHaveLength(2);
    expect(
      within(november).getByRole('link', { name: /港町のセッション/ }),
    ).toHaveAttribute('href', '/sessions/history/harbor?roles=keeper');
    const october = screen.getByRole('region', { name: '2026年10月' });
    expect(
      within(october).getByRole('link', { name: /喫茶店のセッション/ }),
    ).toHaveAttribute('href', '/sessions/history/cafe?roles=keeper');
  });

  it('古い順を URL に書き込み、新しい順に戻すと既定の値を取り除く', async () => {
    const user = userEvent.setup();
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const fetcher = vi.fn<typeof fetch>(async () => Response.json(result));

    render(
      <Subject viewerId="viewer" overview={overview} fetcher={fetcher} />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
          onUrlUpdate,
        }),
      },
    );

    const newest = screen.getByRole('radio', { name: '新しい順' });
    const oldest = screen.getByRole('radio', { name: '古い順' });
    expect(newest).toBeChecked();

    await user.click(oldest);
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledOnce());
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('historySort')).toBe(
      'date_asc',
    );
    expect(onUrlUpdate.mock.lastCall?.[0].options).toMatchObject({
      history: 'push',
      scroll: false,
      shallow: true,
    });
    await user.click(newest);
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(2));
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.has('historySort')).toBe(
      false,
    );
  });

  it('詳細ルートで一覧が非表示の間は取得せず、表示されると取得する', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(result));
    const view = (isListVisible: boolean) => (
      <TwoPaneStateContext.Provider
        value={{ isDetailOpen: true, isListVisible, openedInApp: false }}
      >
        <Subject viewerId="viewer" overview={overview} fetcher={fetcher} />
      </TwoPaneStateContext.Provider>
    );

    const { rerender } = render(view(false), {
      wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
    });
    expect(fetcher).not.toHaveBeenCalled();

    rerender(view(true));
    expect(await screen.findByText('港町のセッション')).toBeVisible();
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
