import { PlayHistoryMonth } from './PlayHistoryMonth';
import { PlayHistoryMonths } from './PlayHistoryMonths';
import { PlayHistoryRow } from './PlayHistoryRow';

import type { Meta, StoryObj } from '@storybook/react';
import type { Route } from 'next';

const meta = {
  title: 'Blocks/PlayHistoryRow',
  component: PlayHistoryRow,
  args: {
    href: '/sessions/train-session' as Route,
    date: '2026-11-22',
    systemName: 'クトゥルフ神話TRPG',
    title: '廃線ラストトレイン卓',
    participants: [
      { userId: 'first', nickname: 'あかね', image: null },
      { userId: 'second', nickname: 'みなと', image: null },
      { userId: 'third', nickname: 'ゆう', image: null },
    ],
    durationMinutes: 300,
    roleLabel: 'GM',
    sessionPhase: 'COMPLETED',
  },
  decorators: [
    (Story, { args }) => (
      <PlayHistoryMonths>
        <PlayHistoryMonth
          heading={args.date ? '2026年11月' : '開催日未定'}
          headingLevel="h2"
        >
          <Story />
        </PlayHistoryMonth>
      </PlayHistoryMonths>
    ),
  ],
} satisfies Meta<typeof PlayHistoryRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Completed: Story = { name: '完了' };
export const Cancelled: Story = {
  name: '中止',
  args: {
    href: '/sessions/library-session' as Route,
    date: '2026-11-08',
    systemName: 'エモクロアTRPG',
    title: '雨音の図書館',
    participants: [
      { userId: 'fourth', nickname: 'こはる', image: null },
      { userId: 'fifth', nickname: 'れい', image: null },
    ],
    durationMinutes: null,
    roleLabel: 'PL',
    sessionPhase: 'CANCELLED',
  },
};
export const Unscheduled: Story = {
  name: '開催日・所要時間なし',
  args: {
    date: undefined,
    durationMinutes: null,
  },
};
