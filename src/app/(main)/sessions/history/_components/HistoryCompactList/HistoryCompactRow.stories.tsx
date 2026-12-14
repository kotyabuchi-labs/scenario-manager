import { HistoryCompactRow } from './HistoryCompactRow';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { Route } from 'next';

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/HistoryCompactRow',
  component: HistoryCompactRow,
  decorators: [
    (Story) => (
      <ul className={styles.compactList_preview}>
        <Story />
      </ul>
    ),
  ],
  args: {
    href: '/sessions/history/train' as Route,
    date: '2026-11-22',
    systemName: 'クトゥルフ神話TRPG',
    title: '廃線ラストトレイン卓',
    roleLabel: 'PL',
    phaseLabel: '完了',
    isSelected: false,
  },
} satisfies Meta<typeof HistoryCompactRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Selected: Story = {
  name: '選択中',
  args: { isSelected: true },
};

export const Unscheduled: Story = {
  name: '開催日未定',
  args: { date: null, phaseLabel: '中止' },
};
