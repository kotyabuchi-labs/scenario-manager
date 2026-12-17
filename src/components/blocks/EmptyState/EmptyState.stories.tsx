import { BellSimple, CalendarX } from '@phosphor-icons/react/ssr';

import { EmptyState } from './EmptyState';

import { Button } from '@/components/elements/button/button';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/EmptyState',
  component: EmptyState,
  args: {
    icon: <BellSimple />,
    title: '通知はまだありません',
    description: 'セッションやフィードバックに動きがあると、ここに届きます',
  },
  tags: ['autodocs'],
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithAction: Story = {
  name: '操作つき',
  args: {
    icon: <CalendarX />,
    title: '未読の通知はありません',
    description: '読み終えた通知は「すべて」で見られます',
    children: (
      <Button type="button" variant="ghost">
        すべての通知を見る
      </Button>
    ),
  },
};
