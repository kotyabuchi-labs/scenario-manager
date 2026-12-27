import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { expect, within } from 'storybook/test';

import {
  createUpcomingSession,
  toCalendarSession,
} from '../../__mocks__/sessionMocks';
import { useUpcomingFilters } from '../useUpcomingFilters';
import { UpcomingTab } from './UpcomingTab';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';

const scheduled = [
  createUpcomingSession({ scheduleDate: '2026-11-01T20:00:00+09:00' }),
  createUpcomingSession({
    gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
    sessionName: '星降る夜の約束',
    scheduleDate: '2026-11-03T21:00:00+09:00',
  }),
];
const empty = { sessions: [], totalCount: 0 };

const UpcomingTabStory = (
  props: Omit<ComponentProps<typeof UpcomingTab>, 'upcomingFilters'>,
) => {
  const upcomingFilters = useUpcomingFilters();
  return <UpcomingTab {...props} upcomingFilters={upcomingFilters} />;
};

const meta = {
  title: 'Pages/Sessions/一覧/Components/UpcomingTab',
  component: UpcomingTabStory,
  decorators: [
    (Story, { parameters }) => (
      <NuqsTestingAdapter hasMemory searchParams={parameters.listQuery ?? ''}>
        <Story />
      </NuqsTestingAdapter>
    ),
  ],
  args: {
    viewerId: 'story',
    today: '2026-11-01',
    fetcher: async (input) => {
      const { pathname, searchParams } = new URL(
        String(input),
        'http://storybook.local',
      );
      if (pathname === '/api/sessions/calendar') {
        return Response.json({ sessions: scheduled.map(toCalendarSession) });
      }
      if (searchParams.get('group') !== 'scheduled') {
        return Response.json(empty);
      }
      const index = searchParams.get('offset') === '0' ? 0 : 1;
      return Response.json({
        sessions: scheduled.slice(index, index + 1),
        totalCount: scheduled.length,
      });
    },
  },
} satisfies Meta<typeof UpcomingTabStory>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };
export const Calendar: Story = {
  name: 'カレンダー表示',
  parameters: { listQuery: '?view=calendar&month=2026-11' },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
};
export const Empty: Story = {
  name: '空',
  args: { fetcher: async () => Response.json(empty) },
};
export const Loading: Story = {
  name: '読み込み中',
  args: { fetcher: () => new Promise<Response>(() => {}) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('status', { name: '参加予定を読み込み中' }),
    ).toBeVisible();
    await expect(
      canvas.getByRole('status', { name: '日程調整・募集中を読み込み中' }),
    ).toBeVisible();
  },
};
export const Failed: Story = {
  name: '取得失敗',
  args: { fetcher: async () => new Response(null, { status: 500 }) },
};
