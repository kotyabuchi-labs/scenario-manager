import { DuplicatePostAlert } from './DuplicatePostAlert';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/DuplicatePostAlert',
  component: DuplicatePostAlert,
  tags: ['autodocs'],
  args: {
    message: '直前の投稿とほぼ同じ内容です。',
    previousPost: {
      feedbackId: '01KDTB0000000000000000000A',
      title: '募集一覧でシステムを2つ選ぶと、1件も出なくなる',
    },
  },
} satisfies Meta<typeof DuplicatePostAlert>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const LongTitle: Story = {
  name: '長い題名',
  args: {
    previousPost: {
      feedbackId: '01KDTB0000000000000000000A',
      title: 'とても長い題名の投稿です。'.repeat(7),
    },
  },
};
