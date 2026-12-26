/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMySession } from '../../../__mocks__/sessionMocks';
import { buildHistoryListUrl } from '../../../listQueries';
import { HistoryList } from '../HistoryList';
import { useHistoryFilters } from '../useHistoryFilters';
import { HistoryCompactList } from './HistoryCompactList';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';

const first = createMySession({
  gameSessionId: 'library',
  sessionName: '雨音の図書館',
  sessionPhase: 'CANCELLED',
  scheduleDate: '2026-10-25',
});
const selected = createMySession({
  gameSessionId: 'train',
  sessionName: '廃線ラストトレイン卓',
  sessionPhase: 'COMPLETED',
  scheduleDate: '2026-11-22',
  myRole: 'PLAYER',
});
const result = { sessions: [first, selected], totalCount: 2 };
const viewerId = 'viewer';
const listQuery = '?roles=keeper%2Cplayer&historySort=date_asc';
const groupCounts = { all: 0, scheduled: 0, adjusting: 0, recruiting: 0 };

const Subject = ({
  fetcher,
  isCompact = true,
}: {
  fetcher: typeof fetch;
  isCompact?: boolean;
}) => {
  const historyFilters = useHistoryFilters(viewerId, fetcher);
  return isCompact ? (
    <HistoryCompactList
      viewerId={viewerId}
      selectedSessionId={selected.gameSessionId}
      historyFilters={historyFilters}
      groupCounts={groupCounts}
      fetcher={fetcher}
    />
  ) : (
    <HistoryList
      viewerId={viewerId}
      historyFilters={historyFilters}
      overview={{
        data: undefined,
        isLoading: false,
        isError: false,
        isFetching: false,
        isPlaceholderData: false,
        errorUpdateCount: 0,
        refetch: vi.fn(),
      }}
      fetcher={fetcher}
    />
  );
};

afterEach(cleanup);

describe('HistoryCompactList', () => {
  it('条件を保つ戻るリンクを出し、月ごとの見出しと選択中の行を表示する', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json(result));
    render(<Subject fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: listQuery,
      }),
    });

    const nav = within(
      screen.getByRole('navigation', { name: '過去のセッション' }),
    );
    expect(
      nav.getByRole('heading', { level: 2, name: '過去のセッション' }),
    ).toBeVisible();
    expect(nav.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      `/sessions/history${listQuery}`,
    );
    expect(
      await nav.findByRole('heading', { level: 3, name: '2026年10月' }),
    ).toBeVisible();
    expect(
      nav.getByRole('heading', { level: 3, name: '2026年11月' }),
    ).toBeVisible();

    const october = within(nav.getByRole('region', { name: '2026年10月' }));
    const november = within(nav.getByRole('region', { name: '2026年11月' }));
    const activeRow = november.getByRole('link', {
      name: /廃線ラストトレイン卓/,
    });
    expect(activeRow).toHaveAttribute('aria-current', 'page');
    expect(activeRow).toHaveAttribute(
      'href',
      `/sessions/history/${selected.gameSessionId}${listQuery}`,
    );
    expect(activeRow).toHaveTextContent('PL・完了');
    expect(
      october.getByRole('link', { name: /雨音の図書館/ }),
    ).not.toHaveAttribute('aria-current');
  });

  it('履歴一覧から縮めた一覧へ切り替えても同じ条件の取得は1回だけ', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json(result));
    const { rerender } = render(
      <Subject fetcher={fetcher} isCompact={false} />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
          searchParams: listQuery,
        }),
      },
    );
    await screen.findByRole('link', { name: /廃線ラストトレイン卓/ });

    rerender(<Subject fetcher={fetcher} />);
    const nav = within(
      screen.getByRole('navigation', { name: '過去のセッション' }),
    );
    expect(
      nav.getByRole('link', { name: /廃線ラストトレイン卓/ }),
    ).toBeVisible();
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      buildHistoryListUrl('sort=date_asc&roles=keeper%2Cplayer', 0),
    ]);
  });

  it('初回取得中は行のスケルトンを表示し、読み込み中と通知する', () => {
    render(<Subject fetcher={() => new Promise<Response>(() => {})} />, {
      wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
    });

    const loading = screen.getByRole('status', { name: '履歴を読み込み中' });
    expect(
      within(loading).getAllByRole('listitem', { hidden: true }),
    ).toHaveLength(3);
  });

  it('取得失敗から再試行し、結果が空ならメッセージを表示する', async () => {
    const user = userEvent.setup();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ sessions: [], totalCount: 0 }));
    render(<Subject fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
    });

    const alert = await screen.findByRole('alert');
    await user.click(within(alert).getByRole('button', { name: '再試行' }));
    expect(
      await screen.findByText('条件に合うセッションはありません'),
    ).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
