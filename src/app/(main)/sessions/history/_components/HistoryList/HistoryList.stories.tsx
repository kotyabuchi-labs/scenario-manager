import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { fn } from 'storybook/test';

import { createMySession } from '../../../__mocks__/sessionMocks';
import { useHistoryFilters } from '../useHistoryFilters';
import { HistoryList } from './HistoryList';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { HistoryListProps } from './HistoryList';

// 一覧だけを見せるため、親（HistoryBrowse）の代わりに条件のフックを呼んで渡す。
const HistoryListStory = (props: Omit<HistoryListProps, 'historyFilters'>) => {
  const historyFilters = useHistoryFilters(props.viewerId, props.fetcher);
  return <HistoryList {...props} historyFilters={historyFilters} />;
};

const result = {
  sessions: [
    createMySession({
      gameSessionId: 'train',
      sessionName: '廃線ラストトレイン卓',
      sessionPhase: 'COMPLETED',
      scheduleDate: '2026-11-22',
      participants: [
        { userId: 'first', nickname: 'しおり', image: null },
        { userId: 'second', nickname: 'みなと', image: null },
      ],
      durationMinutes: 300,
    }),
    createMySession({
      gameSessionId: 'library',
      sessionName: '雨音の図書館',
      sessionPhase: 'CANCELLED',
      scheduleDate: '2026-11-08',
      myRole: 'PLAYER',
    }),
    createMySession({
      gameSessionId: 'lighthouse',
      sessionName: '月蝕の灯台守',
      sessionPhase: 'COMPLETED',
      scheduleDate: '2026-10-25',
      durationMinutes: 240,
      myRole: 'SPECTATOR',
    }),
  ],
  totalCount: 3,
};

const empty = { sessions: [], totalCount: 0 };

const meta = {
  title: 'Pages/Sessions/履歴/Components/HistoryList',
  component: HistoryListStory,
  decorators: [
    (Story) => (
      <NuqsTestingAdapter hasMemory>
        <Story />
      </NuqsTestingAdapter>
    ),
  ],
  args: {
    viewerId: 'story',
    fetcher: async () => Response.json(result),
    overview: {
      data: {
        year: 2026,
        summary: {
          sessionCount: 24,
          keeperCount: 9,
          playMinutes: 5760,
          companionCount: 17,
        },
        facets: {
          roles: { keeper: 9, player: 12, spectator: 3 },
          statuses: { completed: 24, cancelled: 1 },
          systems: [],
        },
      },
      isLoading: false,
      isError: false,
      isFetching: false,
      isPlaceholderData: false,
      errorUpdateCount: 0,
      refetch: fn(),
    },
  },
} satisfies Meta<typeof HistoryListStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Empty: Story = {
  name: '履歴なし',
  args: { fetcher: async () => Response.json(empty) },
};

export const Loading: Story = {
  name: '読み込み中',
  args: {
    fetcher: () => new Promise<Response>(() => {}),
    overview: { ...meta.args.overview, data: undefined, isLoading: true },
  },
};

export const Failed: Story = {
  name: '取得失敗',
  args: { fetcher: async () => new Response(null, { status: 500 }) },
};
