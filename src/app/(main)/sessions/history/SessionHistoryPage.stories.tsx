import { pageStoryUser } from '../../../../../.storybook/components/PageStoryFrame';
import { SessionBrowseStoryFrame } from '../__mocks__/SessionBrowseStoryFrame';
import {
  createMySession,
  createUpcomingSession,
} from '../__mocks__/sessionMocks';
import { LoginPrompt } from '../_components/LoginPrompt';
import { buildHistoryOverviewUrl } from '../listQueries';
import { HistoryBrowse } from './_components/HistoryBrowse';

import type { Meta, StoryObj } from '@storybook/react';
import type {
  HistoryOverview,
  HistorySession,
  SearchResult,
  UpcomingSessionPage,
} from '../interface';

const participants = [
  {
    userId: 'haruka',
    nickname: 'はるか',
    image: '/storybook/avatar-haruka.jpg',
  },
  { userId: 'ren', nickname: 'レン', image: '/storybook/avatar-ren.jpg' },
  {
    userId: 'mofumofu',
    nickname: 'もふもふ',
    image: '/storybook/avatar-mofumofu.jpg',
  },
] satisfies HistorySession['participants'];

const historySessions = [
  createMySession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
    sessionName: '廃線ラストトレイン卓',
    sessionPhase: 'COMPLETED',
    scheduleDate: '2026-11-22',
    myRole: 'KEEPER',
    participants,
    durationMinutes: 300,
  }),
  createMySession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
    sessionName: '雨音の図書館',
    sessionPhase: 'CANCELLED',
    scheduleDate: '2026-11-08',
    myRole: 'PLAYER',
    participants: participants.slice(0, 2),
  }),
  createMySession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
    sessionName: '月のない港',
    sessionPhase: 'COMPLETED',
    scheduleDate: '2026-10-25',
    myRole: 'SPECTATOR',
    participants,
    durationMinutes: 180,
  }),
  createMySession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
    sessionName: '真夜中の観測会',
    sessionPhase: 'COMPLETED',
    scheduleDate: '2026-10-11',
    myRole: null,
    myParticipantStatus: null,
    isOrganizer: true,
    participants: participants.slice(1),
    durationMinutes: 150,
  }),
];

const historySystem = {
  systemId: '01HSYSTEM00000000000000001',
  name: 'クトゥルフ神話TRPG',
  count: historySessions.length,
};

const overview = {
  year: 2026,
  summary: {
    sessionCount: 3,
    keeperCount: 1,
    playMinutes: 630,
    companionCount: 3,
  },
  facets: {
    roles: { keeper: 1, player: 1, spectator: 1 },
    statuses: { completed: 3, cancelled: 1 },
    systems: [historySystem],
  },
} satisfies HistoryOverview;

const emptyOverview = {
  year: overview.year,
  summary: {
    sessionCount: 0,
    keeperCount: 0,
    playMinutes: 0,
    companionCount: 0,
  },
  facets: {
    roles: { keeper: 0, player: 0, spectator: 0 },
    statuses: { completed: 0, cancelled: 0 },
    systems: [],
  },
} satisfies HistoryOverview;

const scheduled = [
  createUpcomingSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
    scheduleDate: '2026-12-12',
    schedulePhase: 'CONFIRMED',
    sessionPhase: 'PREPARATION',
  }),
];
const unscheduled = [
  createUpcomingSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FB0',
    sessionPhase: 'PREPARATION',
  }),
  createUpcomingSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FB1',
    sessionPhase: 'RECRUITING',
  }),
];

type StoryDataState =
  | 'default'
  | 'paged'
  | 'empty'
  | 'loading'
  | 'failed'
  | 'overviewFailed';

const createFetcher =
  (state: StoryDataState = 'default'): typeof fetch =>
  async (input) => {
    const { pathname, searchParams } = new URL(
      String(input),
      'http://storybook.local',
    );

    if (pathname === '/api/sessions/upcoming') {
      const result: UpcomingSessionPage =
        searchParams.get('group') === 'scheduled'
          ? { sessions: scheduled, totalCount: scheduled.length }
          : {
              sessions: unscheduled,
              totalCount: unscheduled.length,
              recruitingCount: 1,
            };
      return Response.json(result);
    }

    if (state === 'loading') return new Promise<Response>(() => {});

    if (pathname === buildHistoryOverviewUrl()) {
      return state === 'overviewFailed'
        ? new Response(null, { status: 500 })
        : Response.json(state === 'empty' ? emptyOverview : overview);
    }

    if (pathname !== '/api/sessions/history') {
      return new Response(null, { status: 404 });
    }
    if (state === 'failed') return new Response(null, { status: 500 });

    const roles = searchParams.get('roles')?.split(',') ?? [];
    const statuses = searchParams.get('statuses')?.split(',') ?? [];
    const systems = searchParams.get('systems')?.split(',') ?? [];
    const source = state === 'empty' ? [] : historySessions;
    const sessions = source.filter(
      ({ myRole, sessionPhase }) =>
        (roles.length === 0 || roles.includes(myRole?.toLowerCase() ?? '')) &&
        (statuses.length === 0 ||
          statuses.includes(sessionPhase.toLowerCase())) &&
        (systems.length === 0 || systems.includes(historySystem.systemId)),
    );
    if (searchParams.get('sort') === 'date_asc') sessions.reverse();

    if (state === 'paged') {
      // 1ページ目を返したあと、「もっと見る」で残りの1件を返す
      const isFirst = (searchParams.get('offset') ?? '0') === '0';
      return Response.json({
        sessions: isFirst ? sessions.slice(0, -1) : sessions.slice(-1),
        totalCount: sessions.length,
      } satisfies SearchResult<HistorySession>);
    }

    return Response.json({
      sessions,
      totalCount: sessions.length,
    } satisfies SearchResult<HistorySession>);
  };

const meta = {
  title: 'Pages/Sessions/履歴',
  component: HistoryBrowse,
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/sessions/history' },
    },
  },
  args: { viewerId: pageStoryUser.userId, fetcher: createFetcher() },
  decorators: [
    (Story, context) => (
      <SessionBrowseStoryFrame
        basePath="/sessions/history"
        user={context.parameters.isGuest === true ? null : pageStoryUser}
        searchParams={new URLSearchParams(
          context.parameters.nextjs?.navigation?.searchParams,
        ).toString()}
        list={
          context.parameters.isGuest === true ? (
            <LoginPrompt message="参加履歴を確認するにはログインが必要です" />
          ) : (
            <Story />
          )
        }
      />
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof HistoryBrowse>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };
export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const Filtered: Story = {
  name: '絞り込み中',
  parameters: {
    nextjs: { navigation: { searchParams: { roles: 'keeper' } } },
  },
};
export const NoMatchingSessions: Story = {
  name: '条件に合わない空',
  parameters: {
    nextjs: {
      navigation: { searchParams: { roles: 'keeper', statuses: 'cancelled' } },
    },
  },
};
/** 最初の取得だけ失敗し、「再試行」で取得できる。 */
const createFailOnceFetcher = (failingPath: string): typeof fetch => {
  const fetchDefault = createFetcher();
  let hasFailed = false;
  return async (input, init) => {
    const { pathname } = new URL(String(input), 'http://storybook.local');
    if (!hasFailed && pathname === failingPath) {
      hasFailed = true;
      return new Response(null, { status: 500 });
    }
    return fetchDefault(input, init);
  };
};

export const RetrySucceeds: Story = {
  name: '一覧の再試行で取得できる',
  args: { fetcher: createFailOnceFetcher('/api/sessions/history') },
};
export const OverviewRetrySucceeds: Story = {
  name: 'まとめの再試行で取得できる',
  args: { fetcher: createFailOnceFetcher(buildHistoryOverviewUrl()) },
};
export const Paged: Story = {
  name: '続きがある',
  args: { fetcher: createFetcher('paged') },
};
export const Empty: Story = {
  name: '履歴なし',
  args: { fetcher: createFetcher('empty') },
};
export const Loading: Story = {
  name: '読み込み中',
  args: { fetcher: createFetcher('loading') },
};
export const Failed: Story = {
  name: '取得失敗',
  args: { fetcher: createFetcher('failed') },
};
export const OverviewFailed: Story = {
  name: 'まとめの取得失敗',
  args: { fetcher: createFetcher('overviewFailed') },
};
export const Guest: Story = {
  name: '未ログイン',
  parameters: { isGuest: true },
};
