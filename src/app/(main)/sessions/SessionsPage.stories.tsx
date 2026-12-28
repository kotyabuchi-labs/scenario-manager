import { expect, within } from 'storybook/test';

import { pageStoryUser } from '../../../../.storybook/components/PageStoryFrame';
import { waitForMockRetry } from '../../../../.storybook/mocks/actionDelay';
import { SessionBrowseStoryFrame } from './__mocks__/SessionBrowseStoryFrame';
import {
  createUpcomingSession,
  toCalendarSession,
} from './__mocks__/sessionMocks';
import { LoginPrompt } from './_components/LoginPrompt';
import { SessionsBrowse } from './_components/SessionsBrowse';
import { SessionDetailContent } from './[id]/_components/SessionDetailContent';
import { Default as DetailContent } from './[id]/_components/SessionDetailContent.stories';

import type { Meta, StoryObj } from '@storybook/react';
import type { CalendarAvailabilityBlock } from './interface';

const selectedId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const today = '2026-11-01';
const scheduled = [
  createUpcomingSession({
    gameSessionId: selectedId,
    sessionName: DetailContent.args.session.sessionName,
    scheduleDate: '2026-11-01T20:00:00+09:00',
    schedulePhase: 'CONFIRMED',
    scheduleTimeBlocks: [
      {
        startAt: '2026-11-01T20:00:00+09:00',
        endAt: '2026-11-01T23:00:00+09:00',
      },
    ],
    isHost: true,
    isOrganizer: true,
    confirmedCount: 3,
    maxParticipantCount: 4,
    sessionPhase: 'PREPARATION',
  }),
  createUpcomingSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
    sessionName: '星降る夜の約束',
    scheduleDate: '2026-11-03T21:00:00+09:00',
    schedulePhase: 'CONFIRMED',
    sessionPhase: 'PREPARATION',
  }),
  createUpcomingSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
    sessionName: '霧の港町',
    scheduleDate: '2026-11-08T13:00:00+09:00',
    schedulePhase: 'CONFIRMED',
    sessionPhase: 'PREPARATION',
  }),
];
const scheduledFirstPage = scheduled.slice(0, 2);
const librarySession = createUpcomingSession({
  gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
  sessionName: '忘れられた図書館',
  isHost: true,
  isOrganizer: true,
  pendingApplicationCount: 2,
  actionLabel: '申請を確認',
});

const unscheduled = [
  librarySession,
  createUpcomingSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
    sessionName: '雨音のアトリエ',
    myRole: 'PLAYER',
    sessionPhase: 'PREPARATION',
    hasAvailabilitySubmission: false,
    actionLabel: 'スケジュールを提出',
  }),
];

const calendarAvailabilityBlock: CalendarAvailabilityBlock = {
  gameSessionId: librarySession.gameSessionId,
  sessionName: librarySession.sessionName,
  startAt: '2026-11-14T22:00:00+09:00',
  endAt: '2026-11-15T02:00:00+09:00',
};

const meta = {
  title: 'Pages/Sessions/一覧',
  component: SessionsBrowse,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions' } },
  },
  args: {
    viewerId: pageStoryUser.userId,
    today,
    fetcher: async (input: Parameters<typeof fetch>[0]) => {
      const { pathname, searchParams } = new URL(
        String(input),
        'http://storybook.local',
      );
      if (pathname === '/api/sessions/calendar') {
        return Response.json({
          sessions: scheduled
            .filter(({ scheduleDate }) =>
              scheduleDate?.startsWith(
                `${searchParams.get('year')}-${searchParams.get('month')?.padStart(2, '0')}`,
              ),
            )
            .map(toCalendarSession),
        });
      }
      if (pathname === '/api/sessions/calendar/availability') {
        const isFixtureMonth =
          searchParams.get('year') === '2026' &&
          searchParams.get('month') === '11';
        return Response.json({
          blocks: isFixtureMonth ? [calendarAvailabilityBlock] : [],
        });
      }
      if (searchParams.get('mode') === 'next') {
        return Response.json({
          gameSessionId: selectedId,
          sessionName: DetailContent.args.session.sessionName,
          startsAt: '2026-11-01T20:00:00+09:00',
          today,
        });
      }
      const group = searchParams.get('group');
      if (group === 'adjusting' || group === 'recruiting') {
        const sessions = unscheduled.filter(
          (session) =>
            (session.sessionPhase === 'RECRUITING') ===
            (group === 'recruiting'),
        );
        return Response.json({ sessions, totalCount: sessions.length });
      }
      if (group === 'unscheduled') {
        return Response.json({
          sessions: unscheduled,
          totalCount: unscheduled.length,
          recruitingCount: unscheduled.filter(
            ({ sessionPhase }) => sessionPhase === 'RECRUITING',
          ).length,
        });
      }
      const sessions =
        searchParams.get('offset') === '0'
          ? scheduledFirstPage
          : scheduled.slice(scheduledFirstPage.length);
      return Response.json({ sessions, totalCount: scheduled.length });
    },
  },
  decorators: [
    (Story, context) => (
      <SessionBrowseStoryFrame
        basePath="/sessions"
        user={context.parameters.isGuest === true ? null : pageStoryUser}
        searchParams={new URLSearchParams(
          context.parameters.nextjs?.navigation?.searchParams,
        ).toString()}
        list={
          context.parameters.isGuest === true ? (
            <LoginPrompt message="参加予定を確認するにはログインが必要です" />
          ) : (
            <Story />
          )
        }
      >
        {context.parameters.showDetail === true ? (
          <SessionDetailContent
            {...DetailContent.args}
            session={{
              ...DetailContent.args.session,
              gameSessionId: selectedId,
              scheduleDate: '2026-11-01T20:00:00+09:00',
            }}
          />
        ) : null}
      </SessionBrowseStoryFrame>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof SessionsBrowse>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
const detailOpenParameters = {
  showDetail: true,
  nextjs: { navigation: { pathname: `/sessions/${selectedId}` } },
};
export const DetailOpen: Story = {
  name: '詳細を開いた状態',
  args: {
    fetcher: async (input) => {
      const { searchParams } = new URL(String(input), 'http://storybook.local');
      if (searchParams.get('group') !== 'scheduled') {
        return meta.args.fetcher(input);
      }

      // 高さの低いビューポートでも、縮めた一覧をスクロールできる件数を用意する。
      const sessions = [
        ...scheduled,
        ...Array.from({ length: 8 }, (_, index) =>
          createUpcomingSession({
            gameSessionId: `01ARZ3NDEKTSV4RRFFQ69G5F${index.toString().padStart(3, '0')}`,
            sessionName: `港の定期セッション 第${index + 1}回`,
            sessionPhase: 'PREPARATION',
            scheduleDate: '2026-11-12T20:00:00+09:00',
            schedulePhase: 'CONFIRMED',
          }),
        ),
      ];
      return Response.json({ sessions, totalCount: sessions.length });
    },
  },
  parameters: detailOpenParameters,
};
export const Empty: Story = {
  name: '空',
  args: {
    fetcher: async (input) => {
      const { pathname, searchParams } = new URL(
        String(input),
        'http://storybook.local',
      );
      if (pathname === '/api/sessions/calendar') {
        return Response.json({ sessions: [] });
      }
      if (pathname === '/api/sessions/calendar/availability') {
        return Response.json({ blocks: [] });
      }
      if (searchParams.get('mode') === 'next') return Response.json(null);
      return Response.json({ sessions: [], totalCount: 0, recruitingCount: 0 });
    },
  },
};
export const Loading: Story = {
  name: '読み込み中',
  args: { fetcher: () => new Promise<Response>(() => {}) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('status', { name: '参加予定を読み込み中' }),
    ).toBeVisible();
  },
};
export const Failed: Story = {
  name: '取得失敗',
  args: {
    fetcher: async (input) => {
      const { searchParams } = new URL(String(input), 'http://storybook.local');
      return searchParams.get('group') === 'scheduled'
        ? new Response(null, { status: 500 })
        : meta.args.fetcher(input);
    },
  },
};
export const Guest: Story = {
  name: '未ログイン',
  parameters: { isGuest: true },
};

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };
export const MobileEmpty: Story = {
  name: '空（スマホ）',
  ...Empty,
  globals: mobile,
};
export const MobileLoading: Story = {
  name: '読み込み中（スマホ）',
  ...Loading,
  globals: mobile,
};
export const MobileFailed: Story = {
  name: '取得失敗（スマホ）',
  ...Failed,
  globals: mobile,
};
export const MobileGuest: Story = {
  name: '未ログイン（スマホ）',
  ...Guest,
  globals: mobile,
};

const calendarSearchParams = { view: 'calendar' };
const calendarParameters = {
  nextjs: { navigation: { searchParams: calendarSearchParams } },
};

export const Calendar: Story = {
  name: 'カレンダー表示',
  parameters: calendarParameters,
};

export const MobileCalendar: Story = {
  ...Calendar,
  name: 'カレンダー表示（スマホ）',
  globals: mobile,
};

export const CalendarWithAvailability: Story = {
  name: '出したスケジュールを重ねた状態',
  parameters: {
    nextjs: {
      navigation: {
        searchParams: { ...calendarSearchParams, availability: 'true' },
      },
    },
  },
};

export const MobileCalendarWithAvailability: Story = {
  ...CalendarWithAvailability,
  name: '出したスケジュールを重ねた状態（スマホ）',
  globals: mobile,
};

export const CalendarEmpty: Story = {
  ...Empty,
  name: 'カレンダーが空',
  parameters: calendarParameters,
};

export const MobileCalendarEmpty: Story = {
  ...CalendarEmpty,
  name: 'カレンダーが空（スマホ）',
  globals: mobile,
};

export const CalendarLoading: Story = {
  name: 'カレンダーの読み込み中',
  parameters: calendarParameters,
  args: {
    fetcher: (input) => {
      const { pathname } = new URL(String(input), 'http://storybook.local');
      return pathname === '/api/sessions/calendar'
        ? new Promise<Response>(() => {})
        : meta.args.fetcher(input);
    },
  },
  play: async ({ canvasElement }) => {
    const calendar = within(
      within(canvasElement).getByRole('region', { name: '2026年11月' }),
    );
    await expect(
      calendar.getByRole('status', { name: 'カレンダーを読み込み中' }),
    ).toBeVisible();
  },
};

export const MobileCalendarLoading: Story = {
  ...CalendarLoading,
  name: 'カレンダーの読み込み中（スマホ）',
  globals: mobile,
};

export const CalendarFailed: Story = {
  name: 'カレンダーの取得失敗',
  parameters: calendarParameters,
  args: {
    fetcher: async (input) => {
      const { pathname } = new URL(String(input), 'http://storybook.local');
      return pathname === '/api/sessions/calendar'
        ? new Response(null, { status: 500 })
        : meta.args.fetcher(input);
    },
  },
};

export const MobileCalendarFailed: Story = {
  ...CalendarFailed,
  name: 'カレンダーの取得失敗（スマホ）',
  globals: mobile,
};

/** 日程未定の組も1件ずつに分け、「もっと見る」で続きを読み込めるようにする。 */
const pagedFetcher: typeof meta.args.fetcher = async (input) => {
  const { searchParams } = new URL(String(input), 'http://storybook.local');
  if (searchParams.get('group') !== 'unscheduled') {
    return meta.args.fetcher(input);
  }
  const isFirstPage = searchParams.get('offset') === '0';
  return Response.json({
    sessions: isFirstPage ? unscheduled.slice(0, 1) : unscheduled.slice(1),
    totalCount: unscheduled.length,
    recruitingCount: unscheduled.filter(
      ({ sessionPhase }) => sessionPhase === 'RECRUITING',
    ).length,
  });
};

/**
 * 対象の要求を URL ごとに決めた回数だけ失敗させ、そのあとは続きのある一覧を返す Story の設定。
 * 再試行で取り直した結果（失敗も成功も）は待ってから返し、再試行の押下で取り直していることを画面で確かめられるようにする。
 * 失敗の回数は Story を開くたびに数え直す（Storybook の画面で開き直しても失敗から始まる）。
 */
const recoverAfterFailures = (failureCounts: (url: URL) => number) => {
  const failed = new Map<string, number>();
  const fetcher: typeof meta.args.fetcher = async (input) => {
    const url = new URL(String(input), 'http://storybook.local');
    const count = failed.get(url.href) ?? 0;
    const failures = failureCounts(url);
    // 失敗させない要求と、立ち直ったあとの要求はすぐ返す
    if (failures === 0 || count > failures) return pagedFetcher(input);
    failed.set(url.href, count + 1);
    if (count > 0) await waitForMockRetry();
    return count < failures
      ? new Response(null, { status: 500 })
      : pagedFetcher(input);
  };
  return {
    beforeEach: () => {
      failed.clear();
    },
    args: { fetcher },
  };
};

/** 参加予定・日程未定の一覧の最初のページを、それぞれ1回だけ失敗させる。 */
const failFirstListPages = (url: URL) =>
  url.searchParams.has('group') && url.searchParams.get('offset') === '0'
    ? 1
    : 0;

export const RetryAfterFailure: Story = {
  ...recoverAfterFailures(failFirstListPages),
  name: '取得失敗からの再試行',
};

export const CalendarRetryAfterFailure: Story = {
  name: 'カレンダーの取得失敗からの再試行',
  parameters: {
    nextjs: {
      navigation: {
        searchParams: { ...calendarSearchParams, availability: 'true' },
      },
    },
  },
  // 月の開催日程は2回、出したスケジュールと日程未定の一覧は1回失敗させる
  ...recoverAfterFailures((url) => {
    if (url.pathname === '/api/sessions/calendar') return 2;
    if (url.pathname === '/api/sessions/calendar/availability') return 1;
    return failFirstListPages(url);
  }),
};

export const DetailOpenRetryAfterFailure: Story = {
  ...recoverAfterFailures(failFirstListPages),
  name: '詳細を開いた状態の取得失敗からの再試行',
  parameters: detailOpenParameters,
};
