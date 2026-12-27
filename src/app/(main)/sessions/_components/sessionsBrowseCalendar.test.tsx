import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import {
  createScheduledSession,
  createSession,
  dayCell,
  jst,
  monthTable,
  sessionId,
  setupSessionsBrowse,
  sidePanel,
} from '@/__tests__/helpers/sessionsBrowse';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const CALENDAR = '/sessions?view=calendar';
const OVERLAY = `${CALENDAR}&availability=true`;
const DECEMBER = '2026年12月';
const OVERLAY_LABEL = '出したスケジュールを重ねる';
const EMPTY_MONTH = 'この月に日程が決まったセッションはありません';

const saturday = createScheduledSession('土曜の卓', [
  { date: '2026-12-12', from: '13:00', to: '17:00' },
]);
const overnight = createScheduledSession('夜通しの卓', [
  { date: '2026-12-18', from: '21:00', endDate: '2026-12-19', to: '02:00' },
]);
const dateOnly = createSession('時刻未定の卓', {
  schedulePhase: 'CONFIRMED',
  scheduleDate: '2026-12-22',
});
const past = createScheduledSession('過ぎた卓', [
  { date: '2026-12-03', from: '19:00', to: '22:00' },
]);
/** 12月の表の最後の週（1月10日まで）に入る、次の月の日程 */
const january = createScheduledSession('年明けの卓', [
  { date: '2027-01-09', from: '10:00', to: '12:00' },
]);
const november = createScheduledSession('先月の卓', [
  { date: '2026-11-14', from: '10:00', to: '12:00' },
]);
const adjusting = createSession('調整中の卓', { sessionPhase: 'PREPARATION' });
const recruiting = createSession('募集中の卓');
const sessions = [
  november,
  past,
  saturday,
  overnight,
  dateOnly,
  january,
  adjusting,
  recruiting,
];

/** 調整中のセッションに出したスケジュール */
const availability = (sessionName: string, date: string, number = 900) => ({
  gameSessionId: sessionId(number),
  sessionName,
  startAt: jst(date, '13:00'),
  endAt: jst(date, '17:00'),
});

const failedResponse = () => new Response(null, { status: 500 });
/** マスに並ぶ予定を、画面に出ている文字で返す（読み上げだけの前置きは除く） */
const entries = (month: string, date: string) =>
  within(dayCell(month, date))
    .queryAllByRole('listitem')
    .map((item) =>
      item.textContent?.replace(/^.*?日（.）|^出したスケジュール /, ''),
    );
const link = (month: string, date: string, name: RegExp | string) =>
  within(dayCell(month, date)).getByRole('link', { name });
const waitForEntries = () =>
  waitFor(() =>
    expect(entries(DECEMBER, '2026-12-12')).toEqual(['13:00 土曜の卓']),
  );
const body = (month = DECEMBER) =>
  within(screen.getByRole('region', { name: month }));
const monthSessions = () =>
  within(screen.getByRole('complementary', { name: 'この月のセッション' }));
/** 指で横に払う */
const swipe = (
  cell: HTMLElement,
  { from, to }: { from: number; to: number },
) => {
  const touch = { pointerId: 1, pointerType: 'touch', isPrimary: true };
  fireEvent.pointerDown(cell, { ...touch, clientX: from, clientY: 100 });
  fireEvent.pointerUp(cell, { ...touch, clientX: to, clientY: 105 });
};
const overlaySwitch = () => screen.getByRole('switch', { name: OVERLAY_LABEL });

const tearDown = () => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
};
const forEachCase = createForEachCase({ setUp: () => {}, tearDown });
afterEach(tearDown);

describe('カレンダー表示への切り替えと表示月', () => {
  it(
    '「カレンダー表示」を押すと今日を含む月のカレンダーに変わり、読み込み直しても残る',
    {
      meta: {
        criteria: [
          'sessions.list.calendar.switch',
          'sessions.list.calendar.view-persists',
          'sessions.list.calendar.default-month',
        ],
      },
    },
    async () => {
      const { user, reload } = setupSessionsBrowse({ sessions });
      await screen.findAllByRole('article');
      await user.click(screen.getByRole('radio', { name: 'カレンダー表示' }));
      await waitForEntries();
      expect(screen.queryAllByRole('article')).toEqual([]);

      reload();
      await waitForEntries();
      expect(
        screen.getByRole('radio', { name: 'カレンダー表示' }),
      ).toBeChecked();
    },
  );

  it(
    'URL の表示月が読めない・範囲の外なら、今日を含む月を出す',
    { meta: { criteria: ['sessions.list.calendar.invalid-month'] } },
    async () => {
      await forEachCase(
        ['abc', '2026-13', '2026-1', '1899-12', '2101-01'],
        async (month) => {
          setupSessionsBrowse({ url: `${CALENDAR}&month=${month}`, sessions });
          await waitForEntries();
        },
      );
      // 端の月は範囲の中
      await forEachCase(
        [
          { month: '1900-01', heading: '1900年1月' },
          { month: '2100-12', heading: '2100年12月' },
        ],
        async ({ month, heading }) => {
          setupSessionsBrowse({ url: `${CALENDAR}&month=${month}` });
          expect(monthTable(heading).getAllByRole('cell')).not.toHaveLength(0);
        },
      );
    },
  );

  it(
    '「前の月」「次の月」で1か月ずつ移り、その月の日程と見出しに変わる',
    {
      meta: {
        criteria: [
          'sessions.list.calendar.month-nav',
          'sessions.list.a11y.calendar-month-announce',
        ],
      },
    },
    async () => {
      const { user } = setupSessionsBrowse({ url: CALENDAR, sessions });
      await waitForEntries();
      const heading = body().getByRole('heading', { name: DECEMBER });
      expect(heading).toHaveAttribute('aria-live', 'polite');

      await user.click(body().getByRole('button', { name: '次の月' }));
      await waitFor(() =>
        expect(entries('2027年1月', '2027-01-09')).toEqual([
          '10:00 年明けの卓',
        ]),
      );
      // 読み上げられるように、同じ要素の文字が変わる
      expect(heading).toHaveTextContent('2027年1月');
      expect(heading).toBeInTheDocument();

      await user.click(
        body('2027年1月').getByRole('button', { name: '前の月' }),
      );
      await waitForEntries();
      await user.click(body().getByRole('button', { name: '前の月' }));
      await waitFor(() =>
        expect(entries('2026年11月', '2026-11-14')).toEqual(['10:00 先月の卓']),
      );
      expect(heading).toHaveTextContent('2026年11月');
    },
  );

  it(
    '本体と左の列のどちらで月を移しても、ブラウザの履歴を増やさない',
    { meta: { criteria: ['sessions.list.calendar.month-nav-history'] } },
    async () => {
      const { user, onUrlUpdate } = setupSessionsBrowse({
        url: CALENDAR,
        sessions,
      });
      await waitForEntries();
      await user.click(body().getByRole('button', { name: '次の月' }));
      await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
      expect(onUrlUpdate.mock.lastCall?.[0]).toMatchObject({
        queryString: '?view=calendar&month=2027-01',
        options: { history: 'replace' },
      });

      await user.click(sidePanel().getByRole('button', { name: '次の月' }));
      await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(2));
      expect(onUrlUpdate.mock.lastCall?.[0]).toMatchObject({
        queryString: '?view=calendar&month=2027-02',
        options: { history: 'replace' },
      });
    },
  );

  it(
    '1900年1月と2100年12月では、その先の月へのボタンが押せず、払っても移らない',
    { meta: { criteria: ['sessions.list.input.month-range'] } },
    async () => {
      await forEachCase(
        [
          {
            month: '1900-01',
            heading: '1900年1月',
            edge: '前の月',
            beyond: { from: 100, to: 200 },
            other: '次の月',
            moved: '1900年2月',
          },
          {
            month: '2100-12',
            heading: '2100年12月',
            edge: '次の月',
            beyond: { from: 200, to: 100 },
            other: '前の月',
            moved: '2100年11月',
          },
        ],
        async ({ month, heading, edge, beyond, other, moved }) => {
          const { user, onUrlUpdate } = setupSessionsBrowse({
            url: `${CALENDAR}&month=${month}`,
          });
          const button = body(heading).getByRole('button', { name: edge });
          expect(button).toHaveAttribute('aria-disabled', 'true');
          await user.click(button);
          swipe(dayCell(heading, `${month}-15`), beyond);
          expect(onUrlUpdate).not.toHaveBeenCalled();

          await user.click(body(heading).getByRole('button', { name: other }));
          await waitFor(() =>
            expect(screen.getByRole('region', { name: moved })).toBeVisible(),
          );
          expect(onUrlUpdate).toHaveBeenCalledTimes(1);
        },
      );
    },
  );

  it(
    '指で左へ払うと次の月に、右へ払うと前の月に移る',
    { meta: { criteria: ['sessions.list.calendar.swipe'] } },
    async () => {
      await forEachCase(
        [
          { from: 200, to: 100, month: '2027年1月' },
          { from: 100, to: 200, month: '2026年11月' },
        ],
        async ({ from, to, month }) => {
          setupSessionsBrowse({ url: CALENDAR, sessions });
          await waitForEntries();
          swipe(dayCell(DECEMBER, '2026-12-12'), { from, to });
          await waitFor(() =>
            expect(screen.getByRole('region', { name: month })).toBeVisible(),
          );
        },
      );
    },
  );
});

describe('マスの日程', () => {
  it(
    '確定した日程を、開始の時刻・日をまたいだ終わりの時刻・名前だけの形で出す',
    {
      meta: {
        criteria: [
          'sessions.list.calendar.confirmed-schedules#cell',
          'sessions.list.calendar.overnight',
          'sessions.list.calendar.date-only',
          'sessions.list.a11y.calendar-entry-name',
        ],
      },
    },
    async () => {
      setupSessionsBrowse({
        url: OVERLAY,
        sessions,
        blocks: [availability('調整中の卓', '2026-12-12')],
      });
      await waitFor(() =>
        expect(entries(DECEMBER, '2026-12-12')).toEqual([
          '13:00 土曜の卓',
          '13:00〜17:00 調整中の卓',
        ]),
      );
      expect(entries(DECEMBER, '2026-12-18')).toEqual(['21:00 夜通しの卓']);
      expect(entries(DECEMBER, '2026-12-19')).toEqual(['〜02:00 夜通しの卓']);
      expect(entries(DECEMBER, '2026-12-22')).toEqual(['時刻未定の卓']);
      // 予定があるのは、日程がある日のマスだけ
      expect(
        monthTable(DECEMBER)
          .getAllByRole('cell')
          .filter((cell) => within(cell).queryAllByRole('listitem').length > 0),
      ).toHaveLength(5);

      expect(link(DECEMBER, '2026-12-12', /./)).toHaveAccessibleName(
        '12月12日（土） 13:00 土曜の卓',
      );
      expect(
        within(dayCell(DECEMBER, '2026-12-12')).getAllByRole('listitem')[1],
      ).toHaveTextContent('出したスケジュール 13:00〜17:00 調整中の卓');
    },
  );

  it(
    '日程を押すと、過ぎた日のものでも詳細が開き、「一覧に戻る」で同じ月のカレンダーに戻る',
    {
      meta: {
        criteria: [
          'sessions.list.calendar.entry-link',
          'sessions.list.calendar.entry-back',
          'sessions.list.calendar.past-days-linked',
        ],
      },
    },
    async () => {
      await forEachCase(
        [
          { month: '2026-12', heading: DECEMBER, date: '2026-12-12' },
          { month: '2026-12', heading: DECEMBER, date: '2026-12-03' },
          { month: '2027-01', heading: '2027年1月', date: '2027-01-09' },
        ],
        async ({ month, heading, date }) => {
          const { follow } = setupSessionsBrowse({
            url: `${CALENDAR}&month=${month}`,
            sessions,
          });
          await waitFor(() => expect(entries(heading, date)).toHaveLength(1));
          const target = sessions.find(({ scheduleDate }) =>
            scheduleDate?.startsWith(date),
          );
          follow(link(heading, date, /./));
          expect(window.location.pathname).toBe(
            `/sessions/${target?.gameSessionId}`,
          );
          expect(
            screen.getByRole('heading', { name: 'セッションの詳細' }),
          ).toBeVisible();

          follow(
            within(
              screen.getByRole('navigation', { name: 'セッション' }),
            ).getByRole('link', { name: '一覧に戻る' }),
          );
          expect(window.location.pathname).toBe('/sessions');
          await waitFor(() => expect(entries(heading, date)).toHaveLength(1));
        },
      );
    },
  );

  it(
    '「日程調整」「募集中」を選んでいても、確定した日程をすべて出す',
    { meta: { criteria: ['sessions.list.calendar.group-independent'] } },
    async () => {
      await forEachCase(['adjusting', 'recruiting'], async (group) => {
        setupSessionsBrowse({ url: `${CALENDAR}&group=${group}`, sessions });
        await waitForEntries();
        expect(entries(DECEMBER, '2026-12-03')).toEqual(['19:00 過ぎた卓']);
        expect(entries(DECEMBER, '2026-12-18')).toEqual(['21:00 夜通しの卓']);
        expect(entries(DECEMBER, '2026-12-22')).toEqual(['時刻未定の卓']);
      });
    },
  );

  it(
    '1日に4件以上の日程があっても、すべて出す',
    { meta: { criteria: ['sessions.list.calendar.all-entries'] } },
    async () => {
      const busy = [10, 12, 14, 16, 18, 20].map((hour) =>
        createScheduledSession(`${hour}時の卓`, [
          { date: '2026-12-12', from: `${hour}:00`, to: `${hour + 1}:00` },
        ]),
      );
      setupSessionsBrowse({ url: CALENDAR, sessions: busy });
      await waitFor(() =>
        expect(entries(DECEMBER, '2026-12-12')).toEqual([
          '10:00 10時の卓',
          '12:00 12時の卓',
          '14:00 14時の卓',
          '16:00 16時の卓',
          '18:00 18時の卓',
          '20:00 20時の卓',
        ]),
      );
    },
  );

  it(
    '表として読み上げ、曜日の列見出しと今日の日付を伝える',
    { meta: { criteria: ['sessions.list.a11y.calendar-table'] } },
    async () => {
      setupSessionsBrowse({ url: CALENDAR, sessions });
      await waitForEntries();
      const table = monthTable(DECEMBER);
      expect(
        table
          .getAllByRole('columnheader')
          .map((header) => header.getAttribute('abbr')),
      ).toEqual([
        '月曜日',
        '火曜日',
        '水曜日',
        '木曜日',
        '金曜日',
        '土曜日',
        '日曜日',
      ]);
      expect(
        table
          .getAllByRole('time')
          .filter((time) => time.getAttribute('aria-current') === 'date')
          .map((time) => time.getAttribute('datetime')),
      ).toEqual(['2026-12-10']);
    },
  );

  it(
    '日程が無い月は、その旨を出して表を残す',
    { meta: { criteria: ['sessions.list.calendar.empty-month'] } },
    async () => {
      setupSessionsBrowse({ url: `${CALENDAR}&month=2027-02`, sessions });
      expect(await body('2027年2月').findByText(EMPTY_MONTH)).toBeVisible();
      expect(dayCell('2027年2月', '2027-02-01')).toBeVisible();
    },
  );
});

describe('この月のセッション', () => {
  const groupNames = () =>
    monthSessions()
      .queryAllByRole('region')
      .map((region) => region.getAttribute('aria-label'));
  const rowNames = (name: string) =>
    within(monthSessions().getByRole('region', { name }))
      .queryAllByRole('link')
      .map((row) => row.getAttribute('href')?.split(/[/?]/)[2]);

  it(
    'その月に日程があるセッションと、開催日が決まっていないセッションを組に分けて出す',
    {
      meta: {
        criteria: [
          'sessions.list.calendar.month-sessions',
          'sessions.list.calendar.month-sessions-group',
        ],
      },
    },
    async () => {
      const inDecember = [past, saturday, overnight, dateOnly].map(
        ({ gameSessionId }) => gameSessionId,
      );
      await forEachCase(
        [
          { group: 'all', groups: ['参加予定', '日程調整・募集中'] },
          { group: 'scheduled', groups: ['参加予定'] },
        ],
        async ({ group, groups }) => {
          setupSessionsBrowse({ url: `${CALENDAR}&group=${group}`, sessions });
          await waitFor(() => expect(rowNames('参加予定')).toEqual(inDecember));
          expect(groupNames()).toEqual(groups);
          if (group === 'all') {
            await waitFor(() =>
              expect(rowNames('日程調整・募集中')).toEqual([
                adjusting.gameSessionId,
                recruiting.gameSessionId,
              ]),
            );
          }
        },
      );
    },
  );
});

describe('出したスケジュールの重ね合わせ', () => {
  it(
    'スイッチを入れると、出したスケジュールをマスに重ね、読み込み直しても残る',
    {
      meta: {
        criteria: [
          'sessions.list.calendar.availability-overlay#cell',
          'sessions.list.calendar.availability-url',
        ],
      },
    },
    async () => {
      const { user, reload } = setupSessionsBrowse({
        url: CALENDAR,
        sessions,
        blocks: [availability('調整中の卓', '2026-12-15')],
      });
      await waitForEntries();
      expect(overlaySwitch()).not.toBeChecked();
      expect(entries(DECEMBER, '2026-12-15')).toEqual([]);

      await user.click(overlaySwitch());
      const expectOverlay = () =>
        waitFor(() => {
          expect(overlaySwitch()).toBeChecked();
          expect(entries(DECEMBER, '2026-12-15')).toEqual([
            '13:00〜17:00 調整中の卓',
          ]);
        });
      await expectOverlay();
      reload();
      await expectOverlay();
    },
  );

  it(
    '重ねたスケジュールはリンクにせず、確定した日程だけをリンクにする',
    { meta: { criteria: ['sessions.list.calendar.availability-not-link'] } },
    async () => {
      setupSessionsBrowse({
        url: OVERLAY,
        sessions,
        blocks: [availability('調整中の卓', '2026-12-12')],
      });
      await waitFor(() =>
        expect(entries(DECEMBER, '2026-12-12')).toHaveLength(2),
      );
      const cell = within(dayCell(DECEMBER, '2026-12-12'));
      expect(
        cell.getAllByRole('link').map((entry) => entry.getAttribute('href')),
      ).toEqual([expect.stringContaining(`/${saturday.gameSessionId}?`)]);
      const overlay = cell.getAllByRole('listitem')[1];
      expect(overlay).toHaveTextContent('調整中の卓');
      expect(overlay?.querySelector('a, button, [tabindex]')).toBeNull();
    },
  );

  it(
    '凡例に、重ねているセッションの名前を3件まで出し、残りは数で出す',
    {
      meta: {
        criteria: [
          'sessions.list.calendar.availability-legend',
          'sessions.list.calendar.availability-legend-overflow',
        ],
      },
    },
    async () => {
      await forEachCase(
        [
          { count: 1, legend: '卓1' },
          { count: 3, legend: '卓1、卓2、卓3' },
          { count: 4, legend: '卓1、卓2、卓3 ほか 1卓' },
          { count: 5, legend: '卓1、卓2、卓3 ほか 2卓' },
        ],
        async ({ count, legend }) => {
          setupSessionsBrowse({
            url: OVERLAY,
            blocks: Array.from({ length: count }, (_, index) =>
              availability(`卓${index + 1}`, `2026-12-1${index}`, index + 1),
            ),
          });
          expect(
            await body().findByText(`出したスケジュール（${legend}）`),
          ).toBeVisible();
        },
      );
    },
  );

  it(
    '表示月に出したスケジュールが無ければ、その旨を出す',
    { meta: { criteria: ['sessions.list.calendar.availability-empty'] } },
    async () => {
      setupSessionsBrowse({
        url: OVERLAY,
        sessions,
        // 表示月の表の最後の週には入るが、表示月ではない日
        blocks: [availability('調整中の卓', '2027-01-05')],
      });
      expect(
        await body().findByText('この月に出したスケジュールはありません'),
      ).toBeVisible();
    },
  );
});

describe('カレンダーの取得の途中と失敗', () => {
  it(
    '日程を取得している間は、読み込み中であることを読み上げる',
    { meta: { criteria: ['sessions.list.loading.calendar'] } },
    async () => {
      const { promise, resolve } = Promise.withResolvers<undefined>();
      setupSessionsBrowse({
        url: CALENDAR,
        sessions,
        respond: ({ pathname }) =>
          pathname === '/api/sessions/calendar' ? promise : undefined,
      });
      expect(
        body().getByRole('status', { name: 'カレンダーを読み込み中' }),
      ).toBeInTheDocument();
      resolve(undefined);
      await waitForEntries();
      expect(
        screen.queryByRole('status', { name: 'カレンダーを読み込み中' }),
      ).not.toBeInTheDocument();
    },
  );

  it(
    '日程の取得に失敗すると、カレンダーとこの月のセッションで知らせ、再試行できる',
    {
      meta: {
        criteria: [
          'sessions.list.error.calendar',
          'sessions.list.error.month-sessions',
          'sessions.list.a11y.errors-announced',
        ],
      },
    },
    async () => {
      // どちらの「再試行」からでも取り直せる
      await forEachCase(['calendar', 'monthSessions'], async (source) => {
        let isFailing = true;
        const { user } = setupSessionsBrowse({
          url: CALENDAR,
          sessions,
          respond: ({ pathname }) =>
            isFailing && pathname === '/api/sessions/calendar'
              ? failedResponse()
              : undefined,
        });
        const alert = await body().findByRole('alert');
        expect(alert).toHaveTextContent('カレンダーを取得できませんでした。');
        const scheduled = within(
          monthSessions().getByRole('region', { name: '参加予定' }),
        );
        expect(
          scheduled.getByText('この月のセッションを取得できませんでした。'),
        ).toBeVisible();
        // 同じ取得の失敗なので、読み上げるのはカレンダーの1か所だけ
        expect(body().getAllByRole('alert')).toEqual([alert]);
        const retries = {
          calendar: within(alert).getByRole('button', { name: '再試行' }),
          monthSessions: scheduled.getByRole('button', { name: '再試行' }),
        };

        isFailing = false;
        await user.click(
          source === 'calendar' ? retries.calendar : retries.monthSessions,
        );
        await waitForEntries();
        expect(screen.queryByText(/取得できませんでした/)).toBeNull();
      });
    },
  );

  it(
    '日程未定の組の取得に失敗すると、この月のセッションで知らせる',
    { meta: { criteria: ['sessions.list.a11y.errors-announced'] } },
    async () => {
      setupSessionsBrowse({
        url: CALENDAR,
        sessions,
        respond: ({ pathname, searchParams }) =>
          pathname === '/api/sessions/upcoming' &&
          searchParams.get('group') === 'unscheduled'
            ? failedResponse()
            : undefined,
      });
      expect(await monthSessions().findByRole('alert')).toHaveTextContent(
        '取得できませんでした',
      );
    },
  );

  it(
    '重ねるスケジュールの取得に失敗しても、スイッチと確定した日程を残して知らせる',
    {
      meta: {
        criteria: [
          'sessions.list.error.availability',
          'sessions.list.error.availability-keeps',
          'sessions.list.a11y.errors-announced',
        ],
      },
    },
    async () => {
      let isFailing = true;
      const { user } = setupSessionsBrowse({
        url: OVERLAY,
        sessions,
        blocks: [availability('調整中の卓', '2026-12-15')],
        respond: ({ pathname }) =>
          isFailing && pathname === '/api/sessions/calendar/availability'
            ? failedResponse()
            : undefined,
      });
      const alert = await body().findByRole('alert');
      expect(alert).toHaveTextContent(
        '出したスケジュールを取得できませんでした。',
      );
      await waitForEntries();
      expect(overlaySwitch()).toBeChecked();

      isFailing = false;
      await user.click(within(alert).getByRole('button', { name: '再試行' }));
      await waitFor(() =>
        expect(entries(DECEMBER, '2026-12-15')).toEqual([
          '13:00〜17:00 調整中の卓',
        ]),
      );
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );
});
