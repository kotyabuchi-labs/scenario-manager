import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { createMySession } from '../../../__mocks__/sessionMocks';
import { useHistoryFilters } from '../useHistoryFilters';
import { HistoryCompactList } from './HistoryCompactList';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { HistoryCompactListProps } from './HistoryCompactList';

const sessions = [
  createMySession({
    gameSessionId: 'train',
    sessionName: '廃線ラストトレイン卓',
    sessionPhase: 'COMPLETED',
    scheduleDate: '2026-11-22',
    myRole: 'PLAYER',
  }),
  createMySession({
    gameSessionId: 'library',
    sessionName: '雨音の図書館',
    sessionPhase: 'CANCELLED',
    scheduleDate: '2026-10-25',
    myRole: 'KEEPER',
  }),
];

const fetcher: typeof fetch = async (input) => {
  const { searchParams } = new URL(String(input), 'http://storybook.local');
  const roles = searchParams.get('roles')?.split(',') ?? [];
  const statuses = searchParams.get('statuses')?.split(',') ?? [];
  const systems = searchParams.get('systems')?.split(',') ?? [];
  const filtered = sessions.filter(
    (session) =>
      (roles.length === 0 ||
        roles.includes(session.myRole?.toLowerCase() ?? '')) &&
      (statuses.length === 0 ||
        statuses.includes(session.sessionPhase.toLowerCase())) &&
      (systems.length === 0 || systems.includes('coc')),
  );
  if (searchParams.get('sort') === 'date_asc') filtered.reverse();
  return Response.json({ sessions: filtered, totalCount: filtered.length });
};

const HistoryCompactListStory = (
  props: Omit<HistoryCompactListProps, 'historyFilters'>,
) => {
  const historyFilters = useHistoryFilters(props.viewerId, props.fetcher);
  return <HistoryCompactList {...props} historyFilters={historyFilters} />;
};

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/HistoryCompactList',
  component: HistoryCompactListStory,
  decorators: [
    (Story, { parameters }) => (
      <NuqsTestingAdapter hasMemory searchParams={parameters.listQuery ?? ''}>
        <div className={styles.compactList_preview}>
          <Story />
        </div>
      </NuqsTestingAdapter>
    ),
  ],
  args: {
    viewerId: 'history-compact-list-story',
    selectedSessionId: 'train',
    fetcher,
    facets: {
      roles: { keeper: 1, player: 1, spectator: 0 },
      statuses: { completed: 1, cancelled: 1 },
      systems: [{ systemId: 'coc', name: 'クトゥルフ神話TRPG', count: 2 }],
    },
    groupCounts: { all: 8, scheduled: 4, adjusting: 3, recruiting: 1 },
  },
} satisfies Meta<typeof HistoryCompactListStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Filtered: Story = {
  name: '絞り込み中',
  parameters: {
    listQuery:
      '?roles=keeper,player&statuses=completed&historySystems=coc&historySort=date_asc',
  },
};

export const Empty: Story = {
  name: '空',
  parameters: { listQuery: '?roles=spectator' },
};

export const Loading: Story = {
  name: '読み込み中',
  args: { fetcher: () => new Promise<Response>(() => {}) },
};

export const Failed: Story = {
  name: '取得失敗',
  args: { fetcher: async () => new Response(null, { status: 500 }) },
};
