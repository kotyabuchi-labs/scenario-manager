import { EmptyState } from './EmptyState';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/一覧/Components/EmptyState',
  component: EmptyState,
  tags: ['autodocs'],
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Upcoming: Story = {
  name: '予定',
  args: {
    type: 'upcoming',
  },
};

export const History: Story = {
  name: '履歴',
  args: {
    type: 'history',
  },
};
