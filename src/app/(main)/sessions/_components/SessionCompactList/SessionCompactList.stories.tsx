import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { createUpcomingSession } from '../../__mocks__/sessionMocks';
import { useUpcomingFilters } from '../useUpcomingFilters';
import { SessionCompactList } from './SessionCompactList';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';

const selected = createUpcomingSession({
  sessionName: '星降る夜の約束',
  scheduleDate: '2026-11-08T13:00:00+09:00',
  schedulePhase: 'CONFIRMED',
  sessionPhase: 'PREPARATION',
  myRole: 'PLAYER',
});
const pending = createUpcomingSession({
  gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  sessionName: '雨音のアトリエ',
  sessionPhase: 'PREPARATION',
  myRole: 'PLAYER',
  hasAvailabilitySubmission: false,
  actionLabel: 'スケジュールを提出',
});
const recruiting = createUpcomingSession({
  gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  sessionName: '忘れられた図書館',
  isHost: true,
  isOrganizer: true,
});

const SessionCompactListStory = (
  props: Omit<ComponentProps<typeof SessionCompactList>, 'upcomingFilters'>,
) => {
  const upcomingFilters = useUpcomingFilters();
  return <SessionCompactList {...props} upcomingFilters={upcomingFilters} />;
};

const meta = {
  title: 'Pages/Sessions/詳細/Components/SessionCompactList',
  component: SessionCompactListStory,
  args: {
    viewerId: 'compact-list-story',
    selectedSessionId: selected.gameSessionId,
    fetcher: async (input) => {
      const { searchParams } = new URL(String(input), 'http://storybook.local');
      const group = searchParams.get('group');
      const sessionsByGroup = {
        scheduled: [selected],
        unscheduled: [pending, recruiting],
        adjusting: [pending],
        recruiting: [recruiting],
      };
      const sessions =
        Object.entries(sessionsByGroup).find(([key]) => key === group)?.[1] ??
        [];
      return Response.json({ sessions, totalCount: sessions.length });
    },
  },
  decorators: [
    (Story, { parameters }) => (
      <NuqsTestingAdapter hasMemory searchParams={parameters.listQuery ?? ''}>
        <div className={styles.compactList_preview}>
          <Story />
        </div>
      </NuqsTestingAdapter>
    ),
  ],
} satisfies Meta<typeof SessionCompactListStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Loading: Story = {
  name: '読み込み中',
  args: {
    viewerId: 'compact-list-loading',
    fetcher: () => new Promise<Response>(() => {}),
  },
};
export const Empty: Story = {
  name: '空',
  args: {
    viewerId: 'compact-list-empty',
    fetcher: async () => Response.json({ sessions: [], totalCount: 0 }),
  },
};
export const LoadFailed: Story = {
  name: '取得失敗',
  args: {
    viewerId: 'compact-list-error',
    fetcher: async () => new Response(null, { status: 500 }),
  },
};
export const UnscheduledOnly: Story = {
  name: '日程未定のみ',
  parameters: { listQuery: '?group=adjusting&view=calendar' },
  args: { selectedSessionId: pending.gameSessionId },
};
export const LongTitle: Story = {
  name: '長いタイトル',
  parameters: { listQuery: '?group=scheduled' },
  args: {
    viewerId: 'compact-list-long-title',
    fetcher: async () =>
      Response.json({
        sessions: [
          {
            ...selected,
            sessionName:
              '閉ざされた海辺の街から見えた星と長い夜をめぐる小さな約束の物語',
          },
        ],
        totalCount: 1,
      }),
  },
};
