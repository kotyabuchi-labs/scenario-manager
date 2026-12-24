import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { vi } from 'vitest';

import { createQueryTestWrapper, createTestQueryClient } from './queryClient';

import {
  createUpcomingSession,
  toCalendarSession,
} from '@/app/(main)/sessions/__mocks__/sessionMocks';
import { SessionShell } from '@/app/(main)/sessions/_components/SessionShell';
import { SessionsBrowse } from '@/app/(main)/sessions/_components/SessionsBrowse';
import { SessionDetailBackLink } from '@/app/(main)/sessions/[id]/_components/SessionDetailBackLink';
import { getCalendarRange } from '@/app/(main)/sessions/calendarRange';
import { JotaiProvider } from '@/components/providers/JotaiProvider';

import type { UserEvent } from '@testing-library/user-event';
import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type {
  CalendarAvailabilityBlock,
  NextUpcomingSession,
  UpcomingSession,
} from '@/app/(main)/sessions/interface';

/** サーバーが決めた日本時間の今日 */
export const TODAY = '2026-12-10';

/** 2ペインに切り替わる本体の幅（1072px）の境目 */
export const WIDE = 1072;
export const NARROW = 1071;

/** テストの中で番号から作る、URL に使える形のセッション ID */
export const sessionId = (number: number) =>
  `01HSESS${String(number).padStart(19, '0')}`;

/** 日本時間の日時（例: `jst('2026-12-12', '13:00')`） */
export const jst = (date: string, time: string) => `${date}T${time}:00+09:00`;

let sessionNumber = 0;
/** 一覧に並べるセッションを、名前と違うところだけを指定して作る。 */
export const createSession = (
  sessionName: string,
  overrides: Partial<UpcomingSession> = {},
): UpcomingSession => {
  sessionNumber += 1;
  return createUpcomingSession({
    gameSessionId: sessionId(sessionNumber),
    sessionName,
    ...overrides,
  });
};

/** 開催日時が確定したセッションを作る。日をまたぐときは endDate に終わる日を渡す。 */
export const createScheduledSession = (
  sessionName: string,
  schedules: {
    date: string;
    from: string;
    to: string;
    endDate?: string;
  }[],
  overrides: Partial<UpcomingSession> = {},
) => {
  const scheduleTimeBlocks = schedules.map(({ date, from, to, endDate }) => ({
    startAt: jst(date, from),
    endAt: jst(endDate ?? date, to),
  }));
  return createSession(sessionName, {
    sessionPhase: 'PREPARATION',
    schedulePhase: 'CONFIRMED',
    scheduleDate: scheduleTimeBlocks[0]?.startAt ?? null,
    scheduleTimeBlocks,
    ...overrides,
  });
};

type SessionsBrowseData = {
  /** 一覧に並ぶセッション。並び順は取得の結果のまま使う */
  sessions?: UpcomingSession[];
  /** 「次の開催まで」のセッション */
  next?: NextUpcomingSession | null;
  /** カレンダーに重ねる、出したスケジュール */
  blocks?: CalendarAvailabilityBlock[];
};

const isRecruiting = ({ sessionPhase }: UpcomingSession) =>
  sessionPhase === 'RECRUITING';

/** 一覧の API の代わり。要求された組と範囲（limit・offset）のセッションを返す。 */
const createSessionsApi =
  ({ sessions = [], next = null, blocks = [] }: SessionsBrowseData) =>
  async (input: Parameters<typeof fetch>[0]): Promise<Response> => {
    const { pathname, searchParams } = new URL(
      String(input),
      'http://localhost',
    );
    if (pathname.startsWith('/api/sessions/calendar')) {
      // 本物と同じく、表示月の前後の週も含めて返す。日時はどれも日本時間で書いてあるので、日付は文字列のまま比べられる
      const { wallStart, wallEnd } = getCalendarRange(
        Number(searchParams.get('year')),
        Number(searchParams.get('month')),
      );
      const isInRange = (time: string | null) =>
        !isNil(time) && time >= wallStart && time < wallEnd;
      if (pathname === '/api/sessions/calendar/availability') {
        return Response.json({
          blocks: blocks.filter(({ startAt }) => isInRange(startAt)),
        });
      }
      return Response.json({
        sessions: sessions
          .filter(
            ({ scheduleDate, scheduleTimeBlocks }) =>
              isInRange(scheduleDate) ||
              scheduleTimeBlocks.some(({ startAt }) => isInRange(startAt)),
          )
          .map(toCalendarSession),
      });
    }
    if (pathname !== '/api/sessions/upcoming') {
      throw new Error(`想定していない取得です: ${pathname}`);
    }
    if (searchParams.get('mode') === 'next') return Response.json(next);

    const unscheduled = sessions.filter(({ scheduleDate }) =>
      isNil(scheduleDate),
    );
    const group = searchParams.get('group');
    const matched =
      group === 'scheduled'
        ? sessions.filter(({ scheduleDate }) => !isNil(scheduleDate))
        : group === 'recruiting'
          ? unscheduled.filter(isRecruiting)
          : group === 'adjusting'
            ? unscheduled.filter((session) => !isRecruiting(session))
            : unscheduled;
    const offset = Number(searchParams.get('offset'));
    return Response.json({
      sessions: matched.slice(
        offset,
        offset + Number(searchParams.get('limit')),
      ),
      totalCount: matched.length,
      recruitingCount: matched.filter(isRecruiting).length,
    });
  };

type SetupSessionsBrowseOptions = SessionsBrowseData & {
  /** 開く URL（例: `/sessions?view=calendar`） */
  url?: string;
  /** 本体の領域（サイドメニューを除いた部分）の幅 */
  width?: number;
  /** 取得の一部を差し替える。`undefined` を返した要求は、既定の API が答える */
  respond?: (url: URL) => Response | undefined | Promise<Response | undefined>;
};

/**
 * セッション一覧の画面を、API だけを差し替えて外枠ごと描画する。
 * 呼び出すテストで `next/navigation` の usePathname・useSearchParams を、いまの URL（window.location）を返すようにモックしておく。
 */
export const setupSessionsBrowse = ({
  url = '/sessions',
  width = WIDE,
  respond,
  ...data
}: SetupSessionsBrowseOptions = {}) => {
  const user = userEvent.setup();
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const defaultApi = createSessionsApi(data);
  const fetcher = vi.fn<typeof fetch>(
    async (input) =>
      (await respond?.(new URL(String(input), 'http://localhost'))) ??
      defaultApi(input),
  );
  // 幅を測るのは外枠だけ。ほかの要素は jsdom の既定（大きさ0）のままにする
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const isShell = !isNil(this.querySelector(':scope > [data-pane-open]'));
      return new DOMRect(0, 0, isShell ? width : 0, 0);
    },
  );

  let close: (() => void) | undefined;
  /** URL を開き直す。画面の状態も取得の結果も残らない */
  const open = (href: string) => {
    close?.();
    window.history.replaceState(null, '', href);
    const { pathname, search } = window.location;
    onUrlUpdate.mockClear();
    ({ unmount: close } = render(
      <JotaiProvider>
        <SessionShell
          basePath="/sessions"
          list={
            <SessionsBrowse viewerId="viewer" today={TODAY} fetcher={fetcher} />
          }
        >
          {pathname === '/sessions' ? null : (
            <>
              <SessionDetailBackLink hideInTwoPane />
              <h1>セッションの詳細</h1>
            </>
          )}
        </SessionShell>
      </JotaiProvider>,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
          searchParams: search,
          onUrlUpdate,
        }),
      },
    ));
  };
  open(url);

  return {
    user,
    onUrlUpdate,
    fetcher,
    /** リンクの行き先を開く */
    follow: (link: HTMLElement) => open(link.getAttribute('href') ?? ''),
    /** 画面が最後に書いた URL のまま、ページを読み込み直す */
    reload: () => {
      const search = onUrlUpdate.mock.lastCall?.[0].searchParams;
      if (isNil(search)) throw new Error('URL がまだ書き換わっていません');
      open(`${window.location.pathname}?${search}`);
    },
  };
};

/** 一覧の区画（「参加予定」「日程調整・募集中」） */
export const sectionRegion = (name: string) =>
  screen.getByRole('region', { name });
export const querySection = (name: string) =>
  screen.queryByRole('region', { name });

/** 区画に出ているカードのセッション名 */
export const cardNames = (section: string) =>
  within(sectionRegion(section))
    .queryAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);

/** セッション名のカード */
export const card = async (name: string) => {
  const title = await screen.findByText(name, { selector: 'article a *' });
  const article = title.closest('article');
  if (isNil(article)) throw new Error(`カードが見つかりません: ${name}`);
  return article;
};

/** 左の列の「表示の切り替え」 */
export const groupFilter = () =>
  within(screen.getByRole('radiogroup', { name: '表示の切り替え' }));

export const sidePanel = () =>
  within(screen.getByRole('region', { name: '表示の切り替え' }));

/** 左の列の月のカレンダー */
export const miniCalendar = () =>
  within(screen.getByRole('region', { name: 'セッションカレンダー' }));

/** 本体のカレンダーの表 */
export const monthTable = (month: string) =>
  within(
    within(screen.getByRole('region', { name: month })).getByRole('table'),
  );

const monthCells = (month: string) => monthTable(month).getAllByRole('cell');

/** 本体のカレンダーの、日付（YYYY-MM-DD）のマス */
export const dayCell = (month: string, date: string) => {
  const cell = monthCells(month).find(
    (element) => element.querySelector('time')?.dateTime === date,
  );
  if (isNil(cell)) throw new Error(`マスが見つかりません: ${date}`);
  return cell;
};

/** 本体のカレンダーで、日付を選んだ印が付いているマス */
export const highlightedDays = (month: string) =>
  monthCells(month).filter((cell) => cell.hasAttribute('data-highlighted'));

/** 並び替えを選ぶ */
export const chooseSort = async (user: UserEvent, name: string) => {
  await user.click(
    screen.getByRole('combobox', { name: '各グループ内の並び替え' }),
  );
  await user.click(await screen.findByRole('option', { name }));
};
