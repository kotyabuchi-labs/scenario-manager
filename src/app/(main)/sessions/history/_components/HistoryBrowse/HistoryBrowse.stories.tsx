import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { createMySession } from '../../../__mocks__/sessionMocks';
import { SessionShell } from '../../../_components/SessionShell';
import { HistoryBrowse } from './HistoryBrowse';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { HistoryOverview } from '../../../interface';

const sessions = [
  createMySession({
    gameSessionId: 'train',
    sessionName: '廃線ラストトレイン卓',
    sessionPhase: 'COMPLETED',
    scheduleDate: '2026-11-22',
    durationMinutes: 300,
    participants: [{ userId: 'first', nickname: 'しおり', image: null }],
  }),
  createMySession({
    gameSessionId: 'library',
    sessionName: '雨音の図書館',
    sessionPhase: 'CANCELLED',
    scheduleDate: '2026-10-25',
    myRole: 'PLAYER',
  }),
];

const overview = {
  year: 2026,
  summary: {
    sessionCount: 1,
    keeperCount: 1,
    playMinutes: 300,
    companionCount: 1,
  },
  facets: {
    roles: { keeper: 1, player: 1, spectator: 0 },
    statuses: { completed: 1, cancelled: 1 },
    systems: [{ systemId: 'coc7', name: 'クトゥルフ神話TRPG', count: 2 }],
  },
} satisfies HistoryOverview;

const fetcher: typeof fetch = async (input) => {
  const { pathname, searchParams } = new URL(String(input), 'http://localhost');
  if (pathname === '/api/sessions/history/overview') {
    return Response.json(overview);
  }
  if (pathname === '/api/sessions/upcoming') {
    return Response.json({ sessions: [], totalCount: 0, recruitingCount: 0 });
  }
  if (pathname !== '/api/sessions/history') {
    return new Response(null, { status: 404 });
  }

  const roles = searchParams.get('roles')?.split(',') ?? [];
  const statuses = searchParams.get('statuses')?.split(',') ?? [];
  const filtered = sessions.filter(
    (session) =>
      (roles.length === 0 ||
        roles.includes(session.myRole?.toLowerCase() ?? '')) &&
      (statuses.length === 0 ||
        statuses.includes(session.sessionPhase.toLowerCase())),
  );
  if (searchParams.get('sort') === 'date_asc') filtered.reverse();
  return Response.json({ sessions: filtered, totalCount: filtered.length });
};

const meta = {
  title: 'Pages/Sessions/履歴/Components/HistoryBrowse',
  component: HistoryBrowse,
  parameters: {
    layout: 'padded',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/sessions/history' },
    },
  },
  decorators: [
    (Story) => (
      <NuqsTestingAdapter hasMemory>
        <SessionShell basePath="/sessions/history" list={<Story />} />
      </NuqsTestingAdapter>
    ),
  ],
  args: { viewerId: 'story', fetcher },
} satisfies Meta<typeof HistoryBrowse>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
