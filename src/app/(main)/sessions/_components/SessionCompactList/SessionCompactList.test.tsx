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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createUpcomingSession } from '../../__mocks__/sessionMocks';
import {
  buildUpcomingListUrl,
  upcomingListQueryOptions,
} from '../../listQueries';
import { SessionsBrowse } from '../SessionsBrowse';
import { useUpcomingFilters } from '../useUpcomingFilters';
import { SessionCompactList } from './SessionCompactList';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';

import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type { ComponentProps } from 'react';

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname,
}));

const viewerId = 'viewer';
const scheduled = createUpcomingSession({
  gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  sessionName: '開催日が決まった卓',
  schedulePhase: 'CONFIRMED',
  scheduleDate: '2026-11-08T04:00:00+00:00',
  myRole: 'PLAYER',
});
const recruiting = createUpcomingSession({
  gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  sessionName: '主催する募集中の卓',
  isHost: true,
  isOrganizer: true,
});
const adjusting = createUpcomingSession({
  gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  sessionName: 'スケジュールを提出する卓',
  sessionPhase: 'PREPARATION',
  actionLabel: 'スケジュールを提出',
  hasAvailabilitySubmission: false,
  myRole: 'PLAYER',
});
const pending = createUpcomingSession({
  gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
  sessionName: '参加を申請した卓',
  scenario: null,
  actionLabel: '承認待ち',
  myParticipantStatus: 'PENDING',
  myRole: 'PLAYER',
});

const fetchUpcoming: typeof fetch = async (input) => {
  const { searchParams } = new URL(String(input), 'http://test.local');
  const groups = {
    scheduled: [scheduled],
    unscheduled: [recruiting, adjusting, pending],
    recruiting: [recruiting, pending],
  };
  const group = searchParams.get('group');
  const sessions = Object.entries(groups).find(([key]) => key === group)?.[1];
  return sessions
    ? Response.json({ sessions, totalCount: sessions.length })
    : new Response(null, { status: 400 });
};

beforeEach(() => {
  usePathname.mockReturnValue(`/sessions/${scheduled.gameSessionId}`);
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(function ResizeObserver() {
      return { observe: vi.fn(), disconnect: vi.fn() };
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const Subject = (
  props: Omit<ComponentProps<typeof SessionCompactList>, 'upcomingFilters'>,
) => {
  const upcomingFilters = useUpcomingFilters();
  return <SessionCompactList {...props} upcomingFilters={upcomingFilters} />;
};

describe('SessionCompactList', () => {
  it('一覧に戻るリンク・区分名・件数・表示の切り替えと選択中の行を表示する', async () => {
    render(
      <Subject
        viewerId={viewerId}
        selectedSessionId={scheduled.gameSessionId}
        fetcher={fetchUpcoming}
      />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
        }),
      },
    );

    const nav = screen.getByRole('navigation', { name: 'セッション' });
    expect(
      within(nav).getByRole('heading', { level: 2, name: 'セッション' }),
    ).toBeVisible();
    expect(
      within(nav).getByRole('link', { name: '一覧に戻る' }),
    ).toHaveAttribute('href', '/sessions');
    expect(
      within(nav).getByRole('combobox', { name: '表示の切り替え' }),
    ).toHaveTextContent('すべて');
    const scheduledRegion = within(nav).getByRole('region', {
      name: '参加予定',
    });
    const unscheduledRegion = within(nav).getByRole('region', {
      name: '日程調整・募集中',
    });
    expect(
      within(unscheduledRegion).getByRole('heading', {
        level: 3,
        name: '日程調整・募集中',
      }),
    ).toBeVisible();
    const selected = await within(scheduledRegion).findByRole('link', {
      name: scheduled.sessionName,
    });

    expect(selected).toHaveAttribute('aria-current', 'page');
    expect(selected).toHaveAccessibleDescription(
      'クトゥルフ神話TRPG 11月8日（日） 13:00〜 ・ PL',
    );
    expect(selected).toHaveTextContent(
      /クトゥルフ神話TRPG.*開催日が決まった卓.*13:00〜 ・ PL/,
    );
    expect(within(selected).getByText('11月').closest('time')).toHaveAttribute(
      'datetime',
      '2026-11-08',
    );
    expect(within(selected).getByText('日')).toBeVisible();
    expect(await within(nav).findByText('4件')).toBeInTheDocument();
    for (const [session, system, description] of [
      [recruiting, 'クトゥルフ神話TRPG', '募集中 ・ 主催 ・ GM'],
      [adjusting, 'クトゥルフ神話TRPG', 'スケジュール未提出 ・ PL'],
      [pending, 'システム未設定', '申請中 ・ PL'],
    ] as const) {
      const row = within(unscheduledRegion).getByRole('link', {
        name: session.sessionName,
      });
      expect(row).not.toHaveAttribute('aria-current');
      expect(row).toHaveAccessibleDescription(
        `${system} 日程未定 ${description}`,
      );
      expect(within(row).getByText(system)).toBeVisible();
      if (session === recruiting) {
        expect(within(row).getByText('主催', { exact: true })).toBeVisible();
        expect(within(row).getByText('GM', { exact: true })).toBeVisible();
      }
      expect(within(row).getByText('未定', { exact: true })).toHaveAttribute(
        'aria-hidden',
        'true',
      );
    }
  });

  it('詳細の表示の切り替えでグループだけを変更し、件数と一覧へのリンクに反映する', async () => {
    const user = userEvent.setup();
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    render(
      <Subject
        viewerId={viewerId}
        selectedSessionId={scheduled.gameSessionId}
        fetcher={fetchUpcoming}
      />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
          searchParams: '?upcomingSort=created_desc&group=scheduled',
          onUrlUpdate,
        }),
      },
    );

    const groupSelect = screen.getByRole('combobox', {
      name: '表示の切り替え',
    });
    expect(groupSelect).toHaveTextContent('参加予定');
    await user.click(groupSelect);
    await user.click(await screen.findByRole('option', { name: '募集中' }));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledOnce());
    const searchParams = onUrlUpdate.mock.lastCall?.[0].searchParams;
    expect(searchParams?.get('group')).toBe('recruiting');
    expect(searchParams?.get('upcomingSort')).toBe('created_desc');
    const nav = await screen.findByRole('navigation', { name: 'セッション' });
    expect(
      within(nav).getByRole('link', { name: '一覧に戻る' }),
    ).toHaveAttribute(
      'href',
      '/sessions?upcomingSort=created_desc&group=recruiting',
    );
    expect(
      within(nav).getByRole('combobox', { name: '表示の切り替え' }),
    ).toHaveTextContent('募集中');
    expect(within(nav).getByText('2件')).toBeInTheDocument();
    expect(
      within(nav).getByRole('link', { name: recruiting.sessionName }),
    ).toBeVisible();
    expect(
      within(nav).queryByRole('link', { name: scheduled.sessionName }),
    ).not.toBeInTheDocument();
  });

  it('最初の取得時は読み込み状態を名前付きで通知する', () => {
    render(
      <Subject
        viewerId={viewerId}
        fetcher={() => new Promise<Response>(() => {})}
      />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
          searchParams: '?group=scheduled',
        }),
      },
    );

    expect(
      screen.getByRole('status', { name: 'セッションを読み込み中' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: '日程調整・募集中' }),
    ).not.toBeInTheDocument();
  });

  it('再取得中に行を残し、aria-busy を付ける', async () => {
    const queryClient = createTestQueryClient();
    const fetcher = vi
      .fn(fetchUpcoming)
      .mockImplementationOnce(fetchUpcoming)
      .mockImplementationOnce(() => new Promise<Response>(() => {}));
    const queryOptions = upcomingListQueryOptions(
      viewerId,
      'date_asc',
      'scheduled',
      fetcher,
    );
    await queryClient.prefetchInfiniteQuery(queryOptions);
    render(<Subject viewerId={viewerId} fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient,
        searchParams: '?group=scheduled',
      }),
    });

    act(() => {
      void queryClient.invalidateQueries({ queryKey: queryOptions.queryKey });
    });

    expect(await screen.findByRole('list', { busy: true })).toBeVisible();
    expect(
      screen.getByRole('link', { name: scheduled.sessionName }),
    ).toBeVisible();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('一覧条件を保ち、詳細を切り替えても取得済みのページを再利用する', async () => {
    const searchParams =
      '?upcomingSort=created_desc&view=calendar&month=2026-11&day=2026-11-08&group=recruiting';
    const queryClient = createTestQueryClient();
    const fetcher = vi.fn(fetchUpcoming);
    await queryClient.prefetchInfiniteQuery(
      upcomingListQueryOptions(viewerId, 'created_desc', 'recruiting', fetcher),
    );

    const renderBrowse = (isListVisible: boolean) => (
      <TwoPaneStateContext.Provider
        value={{ isDetailOpen: true, isListVisible, openedInApp: true }}
      >
        <SessionsBrowse
          viewerId={viewerId}
          today="2026-11-01"
          fetcher={fetcher}
        />
      </TwoPaneStateContext.Provider>
    );
    usePathname.mockReturnValue(`/sessions/${recruiting.gameSessionId}`);
    const { rerender } = render(renderBrowse(false), {
      wrapper: createQueryTestWrapper({ queryClient, searchParams }),
    });
    expect(
      screen.queryByRole('navigation', { name: 'セッション' }),
    ).not.toBeInTheDocument();

    rerender(renderBrowse(true));
    expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      `/sessions${searchParams}`,
    );
    expect(
      screen.getByRole('link', { name: recruiting.sessionName }),
    ).toHaveAttribute('aria-current', 'page');
    const other = screen.getByRole('link', { name: pending.sessionName });
    expect(other).toHaveAttribute(
      'href',
      `/sessions/${pending.gameSessionId}${searchParams}`,
    );
    expect(
      screen.queryByRole('region', { name: '参加予定' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('2件')).toBeInTheDocument();

    const scrollIntoView = vi.fn();
    other.scrollIntoView = scrollIntoView;
    usePathname.mockReturnValue(`/sessions/${pending.gameSessionId}`);
    rerender(renderBrowse(true));
    expect(other).toHaveAttribute('aria-current', 'page');
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('エラーから再試行し、結果が空ならメッセージを表示する', async () => {
    const user = userEvent.setup();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ sessions: [], totalCount: 0 }));
    render(<Subject viewerId={viewerId} fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: '?group=adjusting',
      }),
    });

    const alert = await screen.findByRole('alert');
    await user.click(within(alert).getByRole('button', { name: '再試行' }));
    expect(
      await screen.findByText('日程調整中・募集中のセッションはありません'),
    ).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('0件')).toBeInTheDocument();
  });

  it('もっと見るで該当グループの次のページを追加する', async () => {
    const user = userEvent.setup();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ sessions: [recruiting], totalCount: 2 }),
      )
      .mockResolvedValueOnce(
        Response.json({ sessions: [pending], totalCount: 2 }),
      );
    render(<Subject viewerId={viewerId} fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: '?group=recruiting',
      }),
    });

    await user.click(await screen.findByRole('button', { name: 'もっと見る' }));
    expect(
      await screen.findByRole('link', { name: pending.sessionName }),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: recruiting.sessionName }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'もっと見る' }),
    ).not.toBeInTheDocument();
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      buildUpcomingListUrl('date_asc', 'recruiting', 0),
      buildUpcomingListUrl('date_asc', 'recruiting', 20),
    ]);
  });
});
