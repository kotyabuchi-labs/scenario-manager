import * as styles from '../styles';
import { mockUpcomingSessions } from './_mocks';
import { UpcomingSessions } from './UpcomingSessions';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Home/ホーム/Components/UpcomingSessions',
  component: UpcomingSessions,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div className={styles.mainColumn}>
        <Story />
      </div>
    ),
  ],
  args: {
    upcoming: { sessions: mockUpcomingSessions, totalCount: 6, hasMore: false },
  },
} satisfies Meta<typeof UpcomingSessions>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Empty: Story = {
  name: '空',
  args: { upcoming: { sessions: [], totalCount: 0, hasMore: false } },
};

export const FetchLimit: Story = {
  name: '候補が取得上限に到達',
  args: {
    upcoming: { sessions: mockUpcomingSessions, totalCount: 6, hasMore: true },
  },
};

export const LoadError: Story = {
  name: '読み込み失敗',
  args: { upcoming: null },
};
