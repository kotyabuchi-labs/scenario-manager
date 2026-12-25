import { VoteCount } from './VoteCount';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/共通/Components/VoteCount',
  component: VoteCount,
  parameters: { layout: 'centered' },
  args: { count: 12 },
  tags: ['autodocs'],
} satisfies Meta<typeof VoteCount>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Large: Story = { name: '大', args: { size: 'large' } };

export const ZeroVotes: Story = { name: '0票', args: { count: 0 } };
