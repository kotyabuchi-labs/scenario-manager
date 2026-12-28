// @vitest-environment jsdom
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
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createUpcomingSession } from '../../__mocks__/sessionMocks';
import { buildUpcomingListUrl, sessionListKeys } from '../../listQueries';
import { CalendarView } from '../CalendarView/CalendarView';
import { useUpcomingFilters } from '../useUpcomingFilters';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';

import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type { ComponentProps } from 'react';
import type {
  CalendarAvailabilityData,
  CalendarData,
  CalendarSession,
  UpcomingSessionPage,
} from '../../interface';

const TODAY = '2026-12-05';
const DECEMBER = '2026年12月';
const DECEMBER_QUERY = '?view=calendar&month=2026-12';
const SCHEDULED_QUERY = `${DECEMBER_QUERY}&group=scheduled`;
const CALENDAR_URL = '/api/sessions/calendar?year=2026&month=12';
const AVAILABILITY_URL =
  '/api/sessions/calendar/availability?year=2026&month=12';
const OVERLAY_LABEL = '出したスケジュールを重ねる';
const AGENDA_LABEL = '日ごとの予定';
const MONTH_SESSIONS_LABEL = 'この月のセッション';
const EMPTY_MONTH_MESSAGE = 'この月に日程が決まったセッションはありません';

const makeSession = (
  overrides: Partial<CalendarSession> = {},
): CalendarSession => ({
  gameSessionId: 'id',
  sessionName: '廃線ラストトレイン卓',
  sessionPhase: 'RECRUITING',
  schedulePhase: 'CONFIRMED',
  scheduleDate: TODAY,
  scenario: null,
  scheduleTimeBlocks: [],
  myRole: 'PLAYER',
  isOrganizer: false,
  isHost: false,
  ...overrides,
});

const makeAvailabilityBlock = (
  sessionName: string,
): CalendarAvailabilityData['blocks'][number] => ({
  gameSessionId: sessionName,
  sessionName,
  startAt: '2026-12-05T11:00:00Z',
  endAt: '2026-12-05T15:00:00Z',
});

const calendarResponse = (...sessions: CalendarSession[]) =>
  Response.json({ sessions } satisfies CalendarData);

const availabilityResponse = (...blocks: CalendarAvailabilityData['blocks']) =>
  Response.json({ blocks } satisfies CalendarAvailabilityData);

const upcomingResponse = (...sessions: UpcomingSessionPage['sessions']) =>
  Response.json({
    sessions,
    totalCount: sessions.length,
  } satisfies UpcomingSessionPage);

const getMonthSessions = () =>
  within(screen.getByRole('complementary', { name: MONTH_SESSIONS_LABEL }));

const createCalendarWrapper = (searchParams: string) =>
  createQueryTestWrapper({
    queryClient: createTestQueryClient(),
    searchParams,
  });

afterEach(() => {
  cleanup();
});

const Subject = (
  props: Omit<ComponentProps<typeof CalendarView>, 'upcomingFilters'>,
) => {
  const upcomingFilters = useUpcomingFilters();
  return <CalendarView {...props} upcomingFilters={upcomingFilters} />;
};

describe('CalendarView', () => {
  it.each([
    {
      month: '2026-12',
      heading: DECEMBER,
      weeks: 5,
      firstWeek: ['30', '1', '2', '3', '4', '5', '6'],
    },
    {
      month: '2026-11',
      heading: '2026年11月',
      weeks: 6,
      firstWeek: ['26', '27', '28', '29', '30', '31', '1'],
    },
  ])('$month の曜日を月曜始まりで表示し、週を $weeks 行にする', async ({
    month,
    heading,
    weeks,
    firstWeek,
  }) => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(calendarResponse());
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createCalendarWrapper(
        `?view=calendar&month=${month}&group=scheduled`,
      ),
    });

    expect(
      screen.getByRole('heading', { level: 2, name: heading }),
    ).toBeVisible();
    const table = within(screen.getByRole('table', { name: heading }));
    const headers = table.getAllByRole('columnheader');
    expect(headers.map((header) => header.textContent)).toEqual([
      '月',
      '火',
      '水',
      '木',
      '金',
      '土',
      '日',
    ]);
    expect(headers.map((header) => header.getAttribute('abbr'))).toEqual([
      '月曜日',
      '火曜日',
      '水曜日',
      '木曜日',
      '金曜日',
      '土曜日',
      '日曜日',
    ]);
    for (const header of headers) {
      expect(header).toHaveAttribute('scope', 'col');
    }
    expect(table.getAllByRole('row')).toHaveLength(weeks + 1);
    const cells = table.getAllByRole('cell');
    expect(cells).toHaveLength(weeks * 7);
    expect(cells.slice(0, 7).map((cell) => cell.textContent)).toEqual(
      firstWeek,
    );
    expect(
      await within(screen.getByRole('region', { name: heading })).findByText(
        EMPTY_MONTH_MESSAGE,
      ),
    ).toBeVisible();
    expect(getMonthSessions().getByText(EMPTY_MONTH_MESSAGE)).toBeVisible();
    expect(
      screen.queryByRole('list', { name: AGENDA_LABEL }),
    ).not.toBeInTheDocument();
  });

  it('今日を示し、日程リンクに日付・時刻と一覧の条件を含める', async () => {
    const sessions = [
      makeSession({
        scheduleDate: null,
        scheduleTimeBlocks: [
          { startAt: '2026-12-05T04:00:00Z', endAt: '2026-12-05T07:00:00Z' },
        ],
      }),
      makeSession({
        gameSessionId: 'overnight',
        sessionName: '夜をまたぐ卓',
        scheduleDate: null,
        scheduleTimeBlocks: [
          { startAt: '2026-12-05T13:00:00Z', endAt: '2026-12-05T17:00:00Z' },
        ],
      }),
      makeSession({
        gameSessionId: 'date-only',
        sessionName: '時刻未定の卓',
        scheduleDate: '2026-12-07',
      }),
    ];
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      if (input === AVAILABILITY_URL) return availabilityResponse();
      if (input === CALENDAR_URL) return calendarResponse(...sessions);
      return upcomingResponse();
    });
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createCalendarWrapper(
        `${DECEMBER_QUERY}&availability=true&group=adjusting`,
      ),
    });

    const table = within(screen.getByRole('table', { name: DECEMBER }));
    expect(
      table.getByText('5', { selector: '[aria-current="date"]' }),
    ).toBeVisible();
    const link = await table.findByRole('link', {
      name: '12月5日（土） 13:00 廃線ラストトレイン卓',
    });
    expect(link).toHaveAttribute(
      'href',
      '/sessions/id?view=calendar&month=2026-12&availability=true&group=adjusting',
    );
    expect(table.getAllByRole('link')).toEqual([
      link,
      table.getByRole('link', { name: '12月5日（土） 22:00 夜をまたぐ卓' }),
      table.getByRole('link', { name: '12月6日（日） 〜02:00 夜をまたぐ卓' }),
      table.getByRole('link', { name: '12月7日（月） 時刻未定の卓' }),
    ]);
    expect(
      await screen.findByText('この月に出したスケジュールはありません'),
    ).toBeVisible();
    expect(table.queryByRole('button')).not.toBeInTheDocument();
  });

  it('スマホの一覧は当月の日程と出したスケジュールがある日だけを日付順に並べる', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      if (input === AVAILABILITY_URL) {
        return availabilityResponse({
          ...makeAvailabilityBlock('調整中の卓'),
          startAt: '2026-12-03T13:00:00Z',
          endAt: '2026-12-03T17:00:00Z',
        });
      }
      return calendarResponse(
        makeSession({ scheduleDate: '2026-12-05T04:00:00+00:00' }),
        makeSession({
          gameSessionId: 'previous',
          sessionName: '前月の日程',
          scheduleDate: '2026-11-30',
        }),
      );
    });
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createCalendarWrapper(`${SCHEDULED_QUERY}&availability=true`),
    });

    const agenda = within(
      await screen.findByRole('list', { name: AGENDA_LABEL }),
    );
    const linkName = '12月5日（土） 13:00 廃線ラストトレイン卓';
    const link = await agenda.findByRole('link', { name: linkName });
    expect(await agenda.findByText('00:00〜02:00 調整中の卓')).toBeVisible();
    const dates = agenda.getAllByText(/12月[345]日（.+）/, {
      selector: 'time span',
    });
    expect(dates.map((date) => date.textContent)).toEqual([
      '12月3日（木）',
      '12月4日（金）',
      '12月5日（土）',
    ]);
    expect(agenda.getAllByRole('list')).toHaveLength(dates.length);
    expect(agenda.getByText('22:00〜24:00 調整中の卓')).toHaveTextContent(
      '出したスケジュール',
    );
    expect(agenda.getAllByRole('link')).toEqual([link]);
    const table = within(screen.getByRole('table', { name: DECEMBER }));
    const tableLink = table.getByRole('link', { name: linkName });
    expect(link).toHaveAttribute('href', tableLink.getAttribute('href'));
    expect(link).toHaveAttribute(
      'data-list-return-source',
      'calendar-agenda-2026-12-05-2026-12-05T13:00',
    );
    expect(tableLink).toHaveAttribute(
      'data-list-return-source',
      'calendar-table-2026-12-05-2026-12-05T13:00',
    );
  });

  it('月の一覧に両方の組と最初の日付の行を表示し、詳細リンクに一覧の条件を引き継ぐ', async () => {
    const late = makeSession({ gameSessionId: 'late', sessionName: '後の卓' });
    const overnight = makeSession({
      gameSessionId: 'overnight',
      sessionName: '前月から続く卓',
      sessionPhase: 'PREPARATION',
      scheduleDate: null,
      scheduleTimeBlocks: [
        { startAt: '2026-11-30T13:00:00Z', endAt: '2026-11-30T17:00:00Z' },
      ],
    });
    const unscheduled = createUpcomingSession({
      sessionName: '日程調整中の卓',
    });
    const fetcher = vi.fn<typeof fetch>(async (input) =>
      input === CALENDAR_URL
        ? calendarResponse(late, overnight)
        : upcomingResponse(unscheduled),
    );
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createCalendarWrapper(
        `${DECEMBER_QUERY}&upcomingSort=created_desc`,
      ),
    });

    const aside = getMonthSessions();
    expect(
      aside.getByRole('heading', { level: 2, name: MONTH_SESSIONS_LABEL }),
    ).toBeVisible();
    const scheduled = within(aside.getByRole('region', { name: '参加予定' }));
    const adjusting = within(
      aside.getByRole('region', { name: '日程調整・募集中' }),
    );
    expect(
      scheduled.getByRole('heading', { level: 3, name: '参加予定' }),
    ).toBeVisible();
    expect(
      adjusting.getByRole('heading', { level: 3, name: '日程調整・募集中' }),
    ).toBeVisible();

    const link = await scheduled.findByRole('link', {
      name: overnight.sessionName,
    });
    expect(scheduled.getAllByRole('link')).toEqual([
      link,
      scheduled.getByRole('link', { name: late.sessionName }),
    ]);
    expect(link).toHaveAccessibleDescription(/12月1日（火）.*準備中/);
    const adjustingLink = await adjusting.findByRole('link', {
      name: unscheduled.sessionName,
    });
    for (const [row, id] of [
      [link, overnight.gameSessionId],
      [adjustingLink, unscheduled.gameSessionId],
    ] as const) {
      const url = new URL(row.getAttribute('href') ?? '', 'http://test.local');
      expect(url.pathname).toBe(`/sessions/${id}`);
      expect(url.searchParams.get('view')).toBe('calendar');
      expect(url.searchParams.get('month')).toBe('2026-12');
      expect(url.searchParams.get('upcomingSort')).toBe('created_desc');
    }
    expect(fetcher).toHaveBeenCalledWith(
      buildUpcomingListUrl('created_desc', 'unscheduled', 0),
      expect.anything(),
    );
  });

  it('組の見出しに件数を添え、空の月はほかの組があれば「参加予定」を出さない', async () => {
    const unscheduled = createUpcomingSession({
      sessionName: '日程調整中の卓',
    });
    const fetcher = vi.fn<typeof fetch>(async (input) =>
      input === CALENDAR_URL
        ? calendarResponse(makeSession(), makeSession({ gameSessionId: 'b' }))
        : upcomingResponse(unscheduled),
    );
    const view = render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createCalendarWrapper(DECEMBER_QUERY),
    });

    const aside = getMonthSessions();
    expect(
      await aside.findByRole('heading', { level: 3, name: '参加予定2件' }),
    ).toBeVisible();
    expect(
      await aside.findByRole('heading', {
        level: 3,
        name: '日程調整・募集中1件',
      }),
    ).toBeVisible();
    view.unmount();

    const emptyFetcher = vi.fn<typeof fetch>(async (input) =>
      input === CALENDAR_URL
        ? calendarResponse()
        : upcomingResponse(unscheduled),
    );
    render(<Subject today={TODAY} fetcher={emptyFetcher} />, {
      wrapper: createCalendarWrapper(DECEMBER_QUERY),
    });

    expect(
      await within(screen.getByRole('region', { name: DECEMBER })).findByText(
        EMPTY_MONTH_MESSAGE,
      ),
    ).toBeVisible();
    const emptyAside = getMonthSessions();
    expect(
      emptyAside.queryByRole('region', { name: '参加予定' }),
    ).not.toBeInTheDocument();
    expect(
      emptyAside.getByRole('region', { name: '日程調整・募集中' }),
    ).toBeVisible();
  });

  it('日程の取得に失敗したら右の列にも伝え、件数を出さずに再試行できる', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(calendarResponse(makeSession()));
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createCalendarWrapper(SCHEDULED_QUERY),
    });

    const aside = getMonthSessions();
    expect(
      await aside.findByText('この月のセッションを取得できませんでした。'),
    ).toBeVisible();
    expect(
      aside.getByRole('heading', { level: 3, name: '参加予定' }),
    ).toBeVisible();
    // 読み上げの通知は表の上の1か所だけにする
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    fireEvent.click(aside.getByRole('button', { name: '再試行' }));
    expect(
      await aside.findByRole('heading', { level: 3, name: '参加予定1件' }),
    ).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it.each([
    { group: 'scheduled', title: '参加予定', hiddenTitle: '日程調整・募集中' },
    { group: 'adjusting', title: '日程調整・募集中', hiddenTitle: '参加予定' },
    { group: 'recruiting', title: '日程調整・募集中', hiddenTitle: '参加予定' },
  ] as const)('group=$group は月の一覧の組だけを切り替える', async ({
    group,
    title,
    hiddenTitle,
  }) => {
    const fetcher = vi.fn<typeof fetch>(async (input) =>
      input === CALENDAR_URL
        ? calendarResponse(makeSession())
        : upcomingResponse(),
    );
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createCalendarWrapper(`${DECEMBER_QUERY}&group=${group}`),
    });

    const aside = getMonthSessions();
    expect(aside.getByRole('region', { name: title })).toBeVisible();
    expect(
      aside.queryByRole('region', { name: hiddenTitle }),
    ).not.toBeInTheDocument();
    const table = within(screen.getByRole('table', { name: DECEMBER }));
    expect(
      await table.findByRole('link', { name: /廃線ラストトレイン卓/ }),
    ).toBeVisible();
    if (group === 'scheduled') {
      expect(fetcher).toHaveBeenCalledExactlyOnceWith(
        CALENDAR_URL,
        expect.anything(),
      );
    } else {
      expect(
        await aside.findByText('日程調整中・募集中のセッションはありません'),
      ).toBeVisible();
      expect(fetcher).toHaveBeenCalledWith(
        buildUpcomingListUrl('date_asc', group, 0),
        expect.anything(),
      );
    }
  });

  it('集中した日程をすべて表示し、前後の月のマスには数字だけを表示する', async () => {
    const sessions = Array.from({ length: 6 }, (_, index) =>
      makeSession({
        gameSessionId: `session-${index}`,
        sessionName: `日程${index + 1}`,
      }),
    );
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
      calendarResponse(
        ...sessions,
        makeSession({
          gameSessionId: 'previous',
          sessionName: '前月の日程',
          scheduleDate: '2026-11-30',
        }),
        makeSession({
          gameSessionId: 'next',
          sessionName: '翌月の日程',
          scheduleDate: '2027-01-03',
        }),
      ),
    );
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createCalendarWrapper(SCHEDULED_QUERY),
    });

    const table = within(screen.getByRole('table', { name: DECEMBER }));
    expect(await table.findAllByRole('link')).toHaveLength(sessions.length);
    for (const { sessionName } of sessions) {
      expect(
        table.getByRole('link', { name: `12月5日（土） ${sessionName}` }),
      ).toBeVisible();
    }
    const cells = table.getAllByRole('cell');
    expect(cells.at(0)).toHaveTextContent(/^30$/);
    expect(cells.at(-1)).toHaveTextContent(/^3$/);
  });

  it('スイッチで重ねる取得を始め、URL と4卓以上の凡例に反映する', async () => {
    const user = userEvent.setup();
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(calendarResponse(makeSession()))
      .mockResolvedValueOnce(
        availabilityResponse(
          ...['A', 'B', 'C', 'D', 'E'].map(makeAvailabilityBlock),
          {
            ...makeAvailabilityBlock('A'),
            startAt: '2026-12-06T11:00:00Z',
            endAt: '2026-12-06T15:00:00Z',
          },
        ),
      );
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: SCHEDULED_QUERY,
        onUrlUpdate,
      }),
    });

    const toggle = screen.getByRole('switch', { name: OVERLAY_LABEL });
    const table = within(screen.getByRole('table', { name: DECEMBER }));
    expect(toggle).toHaveAccessibleDescription(
      '日程を調整中の卓に出した空き時間',
    );
    expect(toggle).not.toBeChecked();
    expect(await table.findByRole('link')).toBeVisible();
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      CALENDAR_URL,
      expect.anything(),
    );

    await user.click(toggle);

    expect(toggle).toBeChecked();
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledOnce());
    const update = onUrlUpdate.mock.lastCall?.[0];
    expect(update?.searchParams.get('availability')).toBe('true');
    expect(update?.options.history).toBe('replace');
    expect(fetcher).toHaveBeenCalledWith(AVAILABILITY_URL, expect.anything());
    expect(
      await screen.findByText('出したスケジュール（A、B、C ほか 2卓）'),
    ).toBeVisible();
    expect(
      table.getAllByRole('listitem').map((item) => item.textContent),
    ).toContainEqual(
      expect.stringMatching(/出したスケジュール\s*20:00〜24:00 A/),
    );
    expect(table.getAllByRole('link')).toHaveLength(1);
  });

  it('重ねる取得に失敗しても日程とスイッチを表示し、再試行できる', async () => {
    const availabilityFetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(
        availabilityResponse(makeAvailabilityBlock('調整中の卓')),
      );
    const fetcher = vi.fn<typeof fetch>(async (input, init) =>
      input === AVAILABILITY_URL
        ? availabilityFetcher(input, init)
        : calendarResponse(makeSession()),
    );
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createCalendarWrapper(`${SCHEDULED_QUERY}&availability=true`),
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      '出したスケジュールを取得できませんでした。',
    );
    const table = within(screen.getByRole('table', { name: DECEMBER }));
    expect(
      await table.findByRole('link', { name: /廃線ラストトレイン卓/ }),
    ).toBeVisible();
    const toggle = screen.getByRole('switch', { name: OVERLAY_LABEL });
    expect(toggle).toBeChecked();

    fireEvent.click(within(alert).getByRole('button', { name: '再試行' }));

    expect(
      await screen.findByText('出したスケジュール（調整中の卓）'),
    ).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(availabilityFetcher).toHaveBeenCalledTimes(2);
    expect(toggle).toBeChecked();
  });

  it('一覧が非表示の間は取得せず、一覧が見えると日程・重ねるスケジュール・調整中の卓を取得する', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      if (input === AVAILABILITY_URL) {
        return availabilityResponse(makeAvailabilityBlock('調整中の卓'));
      }
      if (input === CALENDAR_URL) return calendarResponse(makeSession());
      return upcomingResponse(
        createUpcomingSession({ sessionName: '日程未定の卓' }),
      );
    });
    const view = (isListVisible: boolean) => (
      <TwoPaneStateContext.Provider
        value={{ isDetailOpen: true, isListVisible, openedInApp: false }}
      >
        <Subject today={TODAY} fetcher={fetcher} />
      </TwoPaneStateContext.Provider>
    );
    const { rerender } = render(view(false), {
      wrapper: createCalendarWrapper(`${DECEMBER_QUERY}&availability=true`),
    });
    expect(fetcher).not.toHaveBeenCalled();

    rerender(view(true));

    const table = within(screen.getByRole('table', { name: DECEMBER }));
    expect(
      await table.findByRole('link', { name: /廃線ラストトレイン卓/ }),
    ).toBeVisible();
    expect(
      await screen.findByText('出したスケジュール（調整中の卓）'),
    ).toBeVisible();
    expect(
      await getMonthSessions().findByRole('link', { name: '日程未定の卓' }),
    ).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher).toHaveBeenCalledWith(CALENDAR_URL, expect.anything());
    expect(fetcher).toHaveBeenCalledWith(AVAILABILITY_URL, expect.anything());
  });

  it('day に対応するマスとスマホの行を強調し、一覧が表示されたときにスクロールする', () => {
    const session = makeSession();
    const queryClient = createTestQueryClient();
    queryClient.setQueryData<CalendarData>(
      sessionListKeys.calendar(null, 2026, 12),
      { sessions: [session] },
    );
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(calendarResponse(session));
    const view = (isListVisible: boolean) => (
      <TwoPaneStateContext.Provider
        value={{ isDetailOpen: true, isListVisible, openedInApp: false }}
      >
        <Subject today={TODAY} fetcher={fetcher} />
      </TwoPaneStateContext.Provider>
    );
    const { rerender } = render(view(false), {
      wrapper: createQueryTestWrapper({
        queryClient,
        searchParams: `${SCHEDULED_QUERY}&day=${TODAY}`,
      }),
    });
    const table = within(screen.getByRole('table', { name: DECEMBER }));
    const cell = table.getByRole('cell', { name: /廃線ラストトレイン卓/ });
    const agenda = within(screen.getByRole('list', { name: AGENDA_LABEL }));
    const row = agenda
      .getByRole('link', { name: /廃線ラストトレイン卓/ })
      .closest('ol > li');
    if (!(row instanceof HTMLLIElement)) {
      throw new Error('日ごとの一覧に選択日の行が見つかりません');
    }
    const scrollCell = vi.fn();
    const scrollRow = vi.fn();
    cell.scrollIntoView = scrollCell;
    row.scrollIntoView = scrollRow;
    expect(cell).not.toHaveAttribute('data-highlighted');
    expect(row).not.toHaveAttribute('data-highlighted');

    rerender(view(true));

    expect(cell).toHaveAttribute('data-highlighted', 'true');
    expect(row).toHaveAttribute('data-highlighted', 'true');
    expect(scrollCell).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' });
    expect(scrollRow).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' });
  });

  it('月変更とアカウント変更の間は旧結果を表示せず、日程の取得失敗後に再試行できる', async () => {
    const month = Promise.withResolvers<Response>();
    const account = Promise.withResolvers<Response>();
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        calendarResponse(
          makeSession({
            sessionName: '旧予定',
            scheduleDate: null,
            scheduleTimeBlocks: [
              {
                startAt: '2026-11-30T14:00:00Z',
                endAt: '2026-11-30T17:00:00Z',
              },
            ],
          }),
        ),
      )
      .mockReturnValueOnce(month.promise)
      .mockResolvedValueOnce(
        calendarResponse(makeSession({ sessionName: '再取得' })),
      )
      .mockReturnValueOnce(account.promise);
    const view = render(
      <Subject today={TODAY} viewerId="one" fetcher={fetcher} />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
          searchParams:
            '?view=calendar&month=2026-11&day=2026-11-30&group=scheduled',
          onUrlUpdate,
        }),
      },
    );
    const novemberTable = within(
      screen.getByRole('table', { name: '2026年11月' }),
    );
    expect(
      await novemberTable.findByRole('link', { name: /旧予定/ }),
    ).toBeVisible();
    const aside = getMonthSessions();
    expect(aside.getByRole('link', { name: '旧予定' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: '次の月' }));

    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    const table = screen.getByRole('table', { name: DECEMBER });
    expect(within(table).queryByRole('link')).not.toBeInTheDocument();
    expect(aside.queryByRole('link')).not.toBeInTheDocument();
    expect(
      aside.getByRole('status', { name: 'セッションを読み込み中' }),
    ).toBeVisible();
    expect(table).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.getByRole('status', { name: 'カレンダーを読み込み中' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledOnce());
    const update = onUrlUpdate.mock.lastCall?.[0];
    expect(update?.searchParams.get('month')).toBe('2026-12');
    expect(update?.searchParams.has('day')).toBe(false);
    expect(update?.options.history).toBe('replace');

    month.reject(new Error('offline'));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('カレンダーを取得できませんでした。');
    fireEvent.click(within(alert).getByRole('button', { name: '再試行' }));
    expect(
      await within(table).findByRole('link', { name: /再取得/ }),
    ).toBeVisible();
    expect(table).not.toHaveAttribute('aria-busy', 'true');

    view.rerender(<Subject today={TODAY} viewerId="two" fetcher={fetcher} />);
    expect(within(table).queryByRole('link')).not.toBeInTheDocument();
    account.resolve(calendarResponse(makeSession({ sessionName: '新予定' })));
    expect(
      await within(table).findByRole('link', { name: /新予定/ }),
    ).toBeVisible();
  });

  it.each([
    {
      name: '右への横ホイールで次の月',
      act: (table: HTMLElement) =>
        fireEvent.wheel(table, { deltaX: 80, deltaY: 4 }),
      month: '2026-12',
    },
    {
      name: '行単位の左への横ホイールで前の月',
      act: (table: HTMLElement) =>
        fireEvent.wheel(table, { deltaX: -4, deltaMode: 1 }),
      month: '2026-10',
    },
    {
      name: '指の左へのスワイプで次の月',
      act: (table: HTMLElement) => {
        const touch = { pointerId: 1, pointerType: 'touch', isPrimary: true };
        fireEvent.pointerDown(table, { ...touch, clientX: 200, clientY: 100 });
        fireEvent.pointerUp(table, { ...touch, clientX: 120, clientY: 110 });
      },
      month: '2026-12',
    },
  ])('$name に移る', async ({ act: gesture, month }) => {
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(calendarResponse());
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: '?view=calendar&month=2026-11&group=scheduled',
        onUrlUpdate,
      }),
    });

    gesture(screen.getByRole('table', { name: '2026年11月' }));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledOnce());
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('month')).toBe(
      month,
    );
  });

  it.each([
    {
      name: '縦のホイール',
      act: (table: HTMLElement) =>
        fireEvent.wheel(table, { deltaX: 30, deltaY: 120 }),
    },
    {
      name: '短い横のホイール',
      act: (table: HTMLElement) => fireEvent.wheel(table, { deltaX: 20 }),
    },
    {
      name: '斜めのスワイプ',
      act: (table: HTMLElement) => {
        const touch = { pointerId: 1, pointerType: 'touch', isPrimary: true };
        fireEvent.pointerDown(table, { ...touch, clientX: 200, clientY: 100 });
        fireEvent.pointerUp(table, { ...touch, clientX: 120, clientY: 160 });
      },
    },
    {
      name: 'マウスのドラッグ',
      act: (table: HTMLElement) => {
        const mouse = { pointerId: 1, pointerType: 'mouse', isPrimary: true };
        fireEvent.pointerDown(table, { ...mouse, clientX: 200, clientY: 100 });
        fireEvent.pointerUp(table, { ...mouse, clientX: 100, clientY: 100 });
      },
    },
  ])('$name では月を送らない', async ({ act: gesture }) => {
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(calendarResponse());
    render(<Subject today={TODAY} fetcher={fetcher} />, {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: '?view=calendar&month=2026-11&group=scheduled',
        onUrlUpdate,
      }),
    });

    gesture(screen.getByRole('table', { name: '2026年11月' }));

    await waitFor(() => expect(fetcher).toHaveBeenCalled());
    expect(onUrlUpdate).not.toHaveBeenCalled();
    expect(
      screen.getByRole('heading', { level: 2, name: '2026年11月' }),
    ).toBeVisible();
  });

  it('中断を無視する古い応答が新しい閲覧者の予定を上書きしない', async () => {
    const oldRequest = Promise.withResolvers<Response>();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(oldRequest.promise)
      .mockResolvedValueOnce(
        calendarResponse(makeSession({ sessionName: '新予定' })),
      );
    const view = render(
      <Subject today={TODAY} viewerId="one" fetcher={fetcher} />,
      { wrapper: createCalendarWrapper(SCHEDULED_QUERY) },
    );

    view.rerender(<Subject today={TODAY} viewerId="two" fetcher={fetcher} />);

    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    const table = within(screen.getByRole('table', { name: DECEMBER }));
    expect(await table.findByRole('link', { name: /新予定/ })).toBeVisible();
    await act(async () =>
      oldRequest.resolve(
        calendarResponse(makeSession({ sessionName: '旧予定' })),
      ),
    );
    expect(
      screen.queryByRole('link', { name: /旧予定/ }),
    ).not.toBeInTheDocument();
    expect(table.getByRole('link', { name: /新予定/ })).toBeVisible();
  });
});
