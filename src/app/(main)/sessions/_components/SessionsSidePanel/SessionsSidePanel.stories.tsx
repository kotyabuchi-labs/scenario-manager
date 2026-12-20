import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { expect, fn, within } from 'storybook/test';

import { useUpcomingFilters } from '../useUpcomingFilters';
import { SessionsSidePanel } from './SessionsSidePanel';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionsSidePanelProps } from './SessionsSidePanel';

const SessionsSidePanelStory = (
  props: Omit<SessionsSidePanelProps, 'upcomingFilters'>,
) => {
  const upcomingFilters = useUpcomingFilters();
  return <SessionsSidePanel {...props} upcomingFilters={upcomingFilters} />;
};

const meta = {
  title: 'Pages/Sessions/一覧/Components/SessionsSidePanel',
  component: SessionsSidePanelStory,
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <NuqsTestingAdapter hasMemory>
        <div className={styles.storyFrame}>
          <Story />
        </div>
      </NuqsTestingAdapter>
    ),
  ],
  args: {
    counts: { all: 6, scheduled: 3, adjusting: 2, recruiting: 1 },
    nextSession: {
      gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
      sessionName: '星降る夜の約束',
      startsAt: '2026-11-08T20:00:00+09:00',
      today: '2026-11-01',
    },
    month: '2026-11',
    today: '2026-11-01',
    markedDates: ['2026-11-08', '2026-11-21'],
    onPreviousMonth: fn(),
    onNextMonth: fn(),
  },
} satisfies Meta<typeof SessionsSidePanelStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Empty: Story = {
  name: '空',
  args: {
    counts: { all: 0, scheduled: 0, adjusting: 0, recruiting: 0 },
    nextSession: null,
    markedDates: [],
  },
};

export const Loading: Story = {
  name: '読み込み中',
  args: {
    counts: {
      all: undefined,
      scheduled: undefined,
      adjusting: undefined,
      recruiting: undefined,
    },
    nextSession: undefined,
    markedDates: [],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('heading', { name: '次の開催まで' }),
    ).toBeVisible();
    await expect(
      canvas.getByRole('status', { name: '次の開催日程を読み込み中' }),
    ).toBeVisible();
  },
};

export const Failed: Story = {
  name: '取得失敗',
  args: {
    ...Loading.args,
    isNextSessionError: true,
    isCalendarError: true,
  },
};

export const Sheet: Story = { name: 'シート', args: { variant: 'sheet' } };
