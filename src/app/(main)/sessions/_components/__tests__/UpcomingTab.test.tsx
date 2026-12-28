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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createMySession,
  createUpcomingSession,
  toCalendarSession,
} from '../../__mocks__/sessionMocks';
import {
  buildUpcomingListUrl,
  upcomingListQueryOptions,
} from '../../listQueries';
import { UpcomingTab } from '../UpcomingTab/UpcomingTab';
import { useUpcomingFilters } from '../useUpcomingFilters';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';

import type { ComponentProps } from 'react';

const TODAY = '2026-11-01';

const scheduledSession = createMySession({
  gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  sessionName: '開催日が決まった卓',
  scheduleDate: '2026-11-01T20:00:00+09:00',
});
const unscheduledSession = createMySession({
  gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  sessionName: '日程調整中の卓',
  sessionPhase: 'PREPARATION',
});

const fetchUpcoming: typeof fetch = async (input) => {
  const { searchParams } = new URL(String(input), 'http://test.local');
  const session =
    searchParams.get('group') === 'scheduled'
      ? scheduledSession
      : unscheduledSession;
  return Response.json({ sessions: [session], totalCount: 1 });
};

beforeEach(() => {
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
  props: Omit<ComponentProps<typeof UpcomingTab>, 'upcomingFilters'>,
) => {
  const upcomingFilters = useUpcomingFilters();
  return <UpcomingTab {...props} upcomingFilters={upcomingFilters} />;
};

describe('UpcomingTab', () => {
  it('初期結果がない場合に URL の条件で各グループの最初のページを1回だけ取得する', async () => {
    const fetcher = vi.fn(fetchUpcoming);

    render(<Subject today={TODAY} viewerId="viewer" fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: '?upcomingSort=created_desc',
      }),
    });

    expect(await screen.findByText(scheduledSession.sessionName)).toBeVisible();
    expect(
      await screen.findByText(unscheduledSession.sessionName),
    ).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(2);
    const urls = fetcher.mock.calls.map(([url]) => url);
    expect(urls).toContain(
      buildUpcomingListUrl('created_desc', 'scheduled', 0),
    );
    expect(urls).toContain(
      buildUpcomingListUrl('created_desc', 'unscheduled', 0),
    );
  });

  it('カレンダー表示では月の一覧だけに日程調整中の卓を表示する', async () => {
    const session = createUpcomingSession(unscheduledSession);
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const { pathname } = new URL(String(input), 'http://test.local');
      if (pathname === '/api/sessions/calendar') {
        return Response.json({
          sessions: [toCalendarSession(scheduledSession)],
        });
      }
      return Response.json({ sessions: [session], totalCount: 1 });
    });

    render(<Subject today={TODAY} viewerId="viewer" fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: '?view=calendar',
      }),
    });

    expect(screen.getByRole('table', { name: '2026年11月' })).toBeVisible();
    const aside = screen.getByRole('complementary', {
      name: 'この月のセッション',
    });
    const group = within(aside).getByRole('region', {
      name: '日程調整・募集中',
    });
    const link = await within(group).findByRole('link', {
      name: session.sessionName,
    });
    expect(screen.getAllByRole('region', { name: '日程調整・募集中' })).toEqual(
      [group],
    );
    expect(screen.getAllByRole('link', { name: session.sessionName })).toEqual([
      link,
    ]);
  });

  it('最初の取得中は空状態を表示せず、0件と分かってから表示する', async () => {
    const request = Promise.withResolvers<void>();
    const fetcher = vi.fn<typeof fetch>(async () => {
      await request.promise;
      return Response.json({ sessions: [], totalCount: 0 });
    });

    render(<Subject today={TODAY} viewerId="viewer" fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
    });

    const scheduledEmpty = '参加予定のセッションはありません';
    const unscheduledEmpty = '日程未定のセッションはありません';
    const scheduled = screen.getByRole('region', { name: '参加予定' });
    const unscheduled = screen.getByRole('region', {
      name: '日程調整・募集中',
    });
    const scheduledStatus = within(scheduled).getByRole('status', {
      name: '参加予定を読み込み中',
    });
    const unscheduledStatus = within(unscheduled).getByRole('status', {
      name: '日程調整・募集中を読み込み中',
    });
    expect(scheduledStatus).toBeVisible();
    expect(unscheduledStatus).toBeVisible();
    expect(scheduledStatus.closest('[aria-busy="true"]')).toBeNull();
    expect(unscheduledStatus.closest('[aria-busy="true"]')).toBeNull();
    expect(screen.queryByText(scheduledEmpty)).not.toBeInTheDocument();
    expect(screen.queryByText(unscheduledEmpty)).not.toBeInTheDocument();

    await act(async () => request.resolve());
    expect(await screen.findByText(scheduledEmpty)).toBeVisible();
    expect(await screen.findByText(unscheduledEmpty)).toBeVisible();
    expect(
      screen.queryByRole('status', { name: /読み込み中/ }),
    ).not.toBeInTheDocument();
  });

  it('再取得中は既存のカードを表示したまま一覧に読み込み状態を付ける', async () => {
    const queryClient = createTestQueryClient();
    const request = Promise.withResolvers<Response>();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(fetchUpcoming)
      .mockImplementationOnce(() => request.promise);

    render(<Subject today={TODAY} viewerId="viewer" fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient,
        searchParams: '?group=scheduled',
      }),
    });

    const region = screen.getByRole('region', { name: '参加予定' });
    const toggle = within(region).getByRole('button', { name: '参加予定' });
    const card = await within(region).findByRole('link', {
      name: scheduledSession.sessionName,
    });
    const content = document.getElementById(
      toggle.getAttribute('aria-controls') ?? '',
    );
    const { queryKey } = upcomingListQueryOptions(
      'viewer',
      'date_asc',
      'scheduled',
    );
    act(() => {
      void queryClient.invalidateQueries({ queryKey });
    });

    await waitFor(() => expect(content).toHaveAttribute('aria-busy', 'true'));
    expect(card).toBeVisible();
    expect(
      within(region).queryByRole('status', { name: '参加予定を読み込み中' }),
    ).not.toBeInTheDocument();

    const response = await fetchUpcoming(
      buildUpcomingListUrl('date_asc', 'scheduled', 0),
    );
    await act(async () => request.resolve(response));
    await waitFor(() => expect(content).toHaveAttribute('aria-busy', 'false'));
    expect(card).toBeVisible();
  });

  it('件数を表示し、見出しのボタンをキー操作で開閉できる', async () => {
    render(
      <Subject today={TODAY} viewerId="viewer" fetcher={fetchUpcoming} />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
        }),
      },
    );
    const user = userEvent.setup();
    const region = screen.getByRole('region', { name: '参加予定' });
    const button = within(region).getByRole('button', { name: '参加予定' });
    const card = await within(region).findByRole('link', {
      name: scheduledSession.sessionName,
    });
    expect(button).toHaveAccessibleDescription('1件');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const content = document.getElementById(
      button.getAttribute('aria-controls') ?? '',
    );
    expect(content).toContainElement(card);

    button.focus();
    await user.keyboard('{Enter}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(card).not.toBeVisible();
    await user.keyboard(' ');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(card).toBeVisible();
  });

  it.each([
    { group: 'scheduled', title: '参加予定', hiddenTitle: '日程調整・募集中' },
    { group: 'adjusting', title: '日程調整・募集中', hiddenTitle: '参加予定' },
    { group: 'recruiting', title: '日程調整・募集中', hiddenTitle: '参加予定' },
  ] as const)('URL の $group を取得に渡し、同じ条件の次ページを表示する', async ({
    group,
    title,
    hiddenTitle,
  }) => {
    const user = userEvent.setup();
    const firstPage = createMySession({ sessionName: '最初の卓' });
    const nextPage = createMySession({
      gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
      sessionName: '次の卓',
    });
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const { searchParams } = new URL(String(input), 'http://test.local');
      return Response.json({
        sessions: [searchParams.get('offset') === '0' ? firstPage : nextPage],
        totalCount: 2,
      });
    });

    render(<Subject today={TODAY} viewerId="viewer" fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: `?group=${group}`,
      }),
    });

    const region = screen.getByRole('region', { name: title });
    expect(screen.queryByRole('region', { name: hiddenTitle })).toBeNull();
    expect(
      await within(region).findByRole('link', { name: firstPage.sessionName }),
    ).toBeVisible();
    expect(
      within(region).getByRole('button', { name: title }),
    ).toHaveAccessibleDescription('2件');
    await user.click(
      within(region).getByRole('button', { name: 'もっと見る' }),
    );
    expect(
      await within(region).findByRole('link', { name: nextPage.sessionName }),
    ).toBeVisible();
    expect(
      within(region).queryByRole('button', { name: 'もっと見る' }),
    ).toBeNull();
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      buildUpcomingListUrl('date_asc', group, 0),
      buildUpcomingListUrl('date_asc', group, 20),
    ]);
  });

  it('詳細ルートで一覧が非表示の間は取得せず、表示されると取得する', async () => {
    const fetcher = vi.fn(fetchUpcoming);
    const view = (isListVisible: boolean) => (
      <TwoPaneStateContext.Provider
        value={{ isDetailOpen: true, isListVisible, openedInApp: false }}
      >
        <Subject today={TODAY} viewerId="viewer" fetcher={fetcher} />
      </TwoPaneStateContext.Provider>
    );

    const { rerender } = render(view(false), {
      wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
    });
    expect(fetcher).not.toHaveBeenCalled();

    rerender(view(true));
    expect(await screen.findByText(scheduledSession.sessionName)).toBeVisible();
    expect(
      await screen.findByText(unscheduledSession.sessionName),
    ).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
