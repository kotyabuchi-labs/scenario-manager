import { fn } from 'storybook/test';

import { MiniCalendar } from './MiniCalendar';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/MiniCalendar',
  component: MiniCalendar,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
  args: {
    month: '2026-03',
    today: '2026-03-15',
    markedDates: ['2026-03-05', '2026-03-15', '2026-03-22'],
  },
  decorators: [
    (Story) => (
      <div className={styles.storyFrame}>
        <BrowsePanel layout="filter">
          <Story />
        </BrowsePanel>
      </div>
    ),
  ],
} satisfies Meta<typeof MiniCalendar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 開催日程のあるカレンダー */
export const Default: Story = {
  name: '既定',
  args: {
    onPreviousMonth: fn(),
    onNextMonth: fn(),
  },
};

export const PreviousMonth: Story = {
  name: '取得範囲の最初の月',
  args: {
    month: '2026-02',
    onNextMonth: fn(),
  },
};

export const NextMonth: Story = {
  name: '取得範囲の最後の月',
  args: {
    month: '2026-04',
    onPreviousMonth: fn(),
  },
};

/** 開催日程のないカレンダー */
export const Empty: Story = {
  name: '空',
  args: {
    markedDates: [],
  },
};

export const DateLinks: Story = {
  name: '日付リンクあり',
  args: {
    getDateHref: (date) => ({
      pathname: '/sessions',
      query: { view: 'calendar', day: date },
    }),
  },
};
