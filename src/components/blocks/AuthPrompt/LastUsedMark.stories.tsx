import { LastUsedMark } from './LastUsedMark';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/LastUsedMark',
  component: LastUsedMark,
  args: { id: 'last-used' },
} satisfies Meta<typeof LastUsedMark>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
