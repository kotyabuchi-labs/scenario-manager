import { HistoryCompactRowSkeleton } from './HistoryCompactRowSkeleton';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/HistoryCompactRowSkeleton',
  component: HistoryCompactRowSkeleton,
  decorators: [
    (Story) => (
      <ul className={styles.compactList_preview}>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof HistoryCompactRowSkeleton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
