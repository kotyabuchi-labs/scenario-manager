import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  card,
  cardNames,
  createScheduledSession,
  createSession,
  dayCell,
  groupFilter,
  highlightedDays,
  miniCalendar,
  monthTable,
  NARROW,
  setupSessionsBrowse,
  sidePanel,
  TODAY,
  WIDE,
} from '@/__tests__/helpers/sessionsBrowse';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const SCHEDULED = '参加予定';
const UNSCHEDULED = '日程調整・募集中';

const next = createScheduledSession('次の卓', [
  { date: '2026-12-13', from: '20:00', to: '23:00' },
]);
const twice = createScheduledSession('二日ある卓', [
  { date: '2026-12-20', from: '13:00', to: '17:00' },
  { date: '2026-12-27', from: '13:00', to: '17:00' },
]);
const adjusting = createSession('調整中の卓', { sessionPhase: 'PREPARATION' });
const recruiting = createSession('募集中の卓');
const sessions = [next, twice, adjusting, recruiting];

const failedResponse = () => new Response(null, { status: 500 });
const waitForCards = () => screen.findAllByRole('article');
const countdown = () =>
  within(sidePanel().getByRole('region', { name: '次の開催まで' }));
const detailHeading = () =>
  screen.getByRole('heading', { level: 1, name: 'セッションの詳細' });
const compactList = () =>
  within(screen.getByRole('navigation', { name: 'セッション' }));
/** 縮めた一覧に並ぶ行のリンク */
const compactRows = () =>
  compactList()
    .getAllByRole('listitem')
    .map((row) => within(row).getByRole('link'));

const setUp = mockVisibleClientRects;
const tearDown = () => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
};
const forEachCase = createForEachCase({ setUp, tearDown });
beforeEach(setUp);
afterEach(tearDown);

describe('左の列', () => {
  it(
    '「過去のセッション」はセッション履歴へのリンクになる',
    { meta: { criteria: ['sessions.list.side.history-link'] } },
    async () => {
      setupSessionsBrowse({ sessions });
      expect(
        sidePanel().getByRole('link', { name: '過去のセッション' }),
      ).toHaveAttribute('href', '/sessions/history');
    },
  );

  it(
    '「次の開催まで」に残りの日数・開催日時・セッション名を出し、名前を押すと詳細が開く',
    {
      meta: {
        criteria: [
          'sessions.list.side.next-upcoming',
          'sessions.list.side.next-upcoming-link',
        ],
      },
    },
    async () => {
      const { follow } = setupSessionsBrowse({
        sessions,
        next: {
          gameSessionId: next.gameSessionId,
          sessionName: next.sessionName,
          startsAt: next.scheduleTimeBlocks[0]?.startAt ?? '',
          today: TODAY,
        },
      });
      const link = await waitFor(() =>
        countdown().getByRole('link', { name: '次の卓' }),
      );
      expect(countdown().getByText('3')).toBeVisible();
      expect(countdown().getByRole('time')).toHaveTextContent(
        '12月13日（日） 20:00〜',
      );
      follow(link);
      expect(window.location.pathname).toBe(`/sessions/${next.gameSessionId}`);
      expect(detailHeading()).toBeVisible();
    },
  );

  it(
    '今日以降の確定した日程が無ければ、予定が無いことを出す',
    { meta: { criteria: ['sessions.list.side.next-upcoming-none'] } },
    async () => {
      setupSessionsBrowse({ sessions: [adjusting], next: null });
      await waitFor(() =>
        expect(
          countdown().getByText('予定されているセッションはありません'),
        ).toBeVisible(),
      );
      expect(countdown().queryByRole('link')).not.toBeInTheDocument();
    },
  );

  it(
    '月のカレンダーは、確定した日程がある日にだけ印を出す',
    { meta: { criteria: ['sessions.list.side.mini-calendar-marks'] } },
    async () => {
      setupSessionsBrowse({ sessions });
      const marks = () =>
        miniCalendar()
          .queryAllByRole('link', { name: /セッションあり/ })
          .map((link) => link.querySelector('time')?.dateTime);
      await waitFor(() =>
        expect(marks()).toEqual(['2026-12-13', '2026-12-20', '2026-12-27']),
      );
    },
  );

  it(
    '月のカレンダーの日付を押すと、その日を含む月のカレンダー表示になり、押した日に印が付く',
    {
      meta: {
        criteria: [
          'sessions.list.side.mini-calendar-day',
          'sessions.list.side.mini-calendar-day-mark',
        ],
      },
    },
    async () => {
      await forEachCase(
        [
          { day: '12月20日', date: '2026-12-20', month: '2026年12月' },
          // 前後の月の日付は、その日を含む月を開く
          { day: '11月30日', date: '2026-11-30', month: '2026年11月' },
          { day: '1月5日', date: '2027-01-05', month: '2027年1月' },
        ],
        async ({ day, date, month }) => {
          const { follow } = setupSessionsBrowse({ sessions });
          follow(
            miniCalendar().getByRole('link', {
              name: new RegExp(`^${day}`),
            }),
          );
          expect(monthTable(month).getAllByRole('columnheader')).toHaveLength(
            7,
          );
          expect(highlightedDays(month)).toEqual([dayCell(month, date)]);
        },
      );
    },
  );
});

describe('狭い画面の絞り込み', () => {
  const filterButton = () =>
    screen.queryByRole('button', { name: /^絞り込み/ });

  it(
    '本体の幅が1072pxより狭いと左の列を出さず、「絞り込み」から表示の切り替えのシートを開く',
    { meta: { criteria: ['sessions.list.side.mobile-sheet'] } },
    async () => {
      setupSessionsBrowse({ sessions, width: WIDE });
      await waitForCards();
      expect(filterButton()).not.toBeInTheDocument();
      expect(sidePanel().getByRole('radiogroup')).toBeVisible();

      await forEachCase([NARROW], async (width) => {
        const { user } = setupSessionsBrowse({ sessions, width });
        await waitForCards();
        expect(
          screen.queryByRole('radiogroup', { name: '表示の切り替え' }),
        ).not.toBeInTheDocument();
        expect(screen.queryByText('次の開催まで')).not.toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: '絞り込み' }));
        const sheet = await screen.findByRole('dialog', { name: '絞り込み' });
        await user.click(
          within(sheet).getByRole('radio', { name: /^日程調整/ }),
        );
        await user.click(
          await within(sheet).findByRole('button', { name: '1件を表示' }),
        );
        await waitFor(() =>
          expect(cardNames(UNSCHEDULED)).toEqual(['調整中の卓']),
        );
      });
    },
  );

  it(
    '「すべて」以外を選んでいる間だけ、「絞り込み」に適用中の1件を出す',
    { meta: { criteria: ['sessions.list.side.mobile-active-count'] } },
    async () => {
      await forEachCase(
        [
          { query: '', name: '絞り込み' },
          { query: '?group=scheduled', name: '絞り込み1件適用中' },
          { query: '?group=adjusting', name: '絞り込み1件適用中' },
          { query: '?group=recruiting', name: '絞り込み1件適用中' },
        ],
        async ({ query, name }) => {
          setupSessionsBrowse({
            url: `/sessions${query}`,
            sessions,
            width: NARROW,
          });
          await waitForCards();
          expect(filterButton()).toHaveAccessibleName(name);
        },
      );
    },
  );
});

describe('左の列の取得の失敗', () => {
  it(
    '「次の開催まで」が取れなくても、ほかの内容と一覧は残す',
    { meta: { criteria: ['sessions.list.error.next-upcoming'] } },
    async () => {
      setupSessionsBrowse({
        sessions,
        respond: ({ searchParams }) =>
          searchParams.get('mode') === 'next' ? failedResponse() : undefined,
      });
      await waitFor(() =>
        expect(
          countdown().getByText('次の開催日程を取得できませんでした'),
        ).toBeVisible(),
      );
      await waitForCards();
      expect(
        groupFilter().getByRole('radio', { name: 'すべて4件' }),
      ).toBeChecked();
      expect(
        await miniCalendar().findAllByRole('link', { name: /セッションあり/ }),
      ).toHaveLength(3);
      expect(cardNames(SCHEDULED)).toEqual(['次の卓', '二日ある卓']);
      expect(cardNames(UNSCHEDULED)).toEqual(['調整中の卓', '募集中の卓']);
    },
  );

  it(
    '月のカレンダーの日程が取れなければ、その旨を出す',
    { meta: { criteria: ['sessions.list.error.mini-calendar'] } },
    async () => {
      setupSessionsBrowse({
        sessions,
        respond: ({ pathname }) =>
          pathname === '/api/sessions/calendar' ? failedResponse() : undefined,
      });
      expect(
        await sidePanel().findByText('開催日程を取得できませんでした'),
      ).toBeVisible();
    },
  );
});

describe('詳細を開いたとき', () => {
  const openFromCard = async (
    options: Parameters<typeof setupSessionsBrowse>[0],
    name: string,
  ) => {
    const browse = setupSessionsBrowse({ sessions, ...options });
    browse.follow(within(await card(name)).getByRole('link'));
    expect(detailHeading()).toBeVisible();
    return browse;
  };

  it(
    '幅が1072px以上なら、左に縮めた一覧が残り、開いているセッションの行が選ばれる',
    {
      meta: {
        criteria: [
          'sessions.list.detail.compact-list',
          'sessions.list.a11y.compact-current',
        ],
      },
    },
    async () => {
      await openFromCard({ width: WIDE }, '調整中の卓');
      await waitFor(() => expect(compactRows()).toHaveLength(4));
      const rows = compactRows();
      expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual([
        null,
        null,
        'page',
        null,
      ]);
      expect(rows[2]).toHaveAccessibleName('調整中の卓');
    },
  );

  it(
    '幅が1072pxより狭いと、一覧を出さずに詳細だけを出す',
    { meta: { criteria: ['sessions.list.detail.narrow-detail-only'] } },
    async () => {
      await openFromCard({ width: NARROW }, '調整中の卓');
      expect(
        screen.queryByRole('navigation', { name: 'セッション' }),
      ).not.toBeInTheDocument();
      expect(screen.queryAllByRole('article')).toEqual([]);
      expect(
        screen.queryByRole('radiogroup', { name: '表示の切り替え' }),
      ).not.toBeInTheDocument();
    },
  );

  it(
    '「一覧に戻る」で、詳細を開く前と同じ条件の一覧に戻る',
    { meta: { criteria: ['sessions.list.detail.back-to-list'] } },
    async () => {
      const query = 'upcomingSort=created_desc&group=adjusting';
      await forEachCase([WIDE, NARROW], async (width) => {
        const { follow } = await openFromCard(
          { url: `/sessions?${query}`, width },
          '調整中の卓',
        );
        const pane =
          width === WIDE
            ? compactList()
            : within(screen.getByRole('region', { name: 'セッション詳細' }));
        follow(pane.getByRole('link', { name: '一覧に戻る' }));

        expect(window.location.pathname).toBe('/sessions');
        expect(window.location.search).toBe(`?${query}`);
        await waitForCards();
        expect(cardNames(UNSCHEDULED)).toEqual(['調整中の卓']);
        expect(
          screen.getByRole('combobox', { name: '各グループ内の並び替え' }),
        ).toHaveTextContent('登録日順');
      });
    },
  );

  it(
    '縮めた一覧の「表示の切り替え」を変えると、出るセッションだけが変わり、詳細は残る',
    { meta: { criteria: ['sessions.list.detail.compact-group'] } },
    async () => {
      const { user } = await openFromCard({ width: WIDE }, '調整中の卓');
      await waitFor(() => expect(compactRows()).toHaveLength(4));
      for (const { option, names } of [
        { option: '募集中', names: ['募集中の卓'] },
        { option: '参加予定', names: ['次の卓', '二日ある卓'] },
      ]) {
        await user.click(
          compactList().getByRole('combobox', { name: '表示の切り替え' }),
        );
        await user.click(await screen.findByRole('option', { name: option }));
        await waitFor(() => {
          const rows = compactRows();
          expect(rows).toHaveLength(names.length);
          for (const [index, name] of names.entries())
            expect(rows[index]).toHaveAccessibleName(name);
        });
        expect(detailHeading()).toBeVisible();
      }
    },
  );
});
