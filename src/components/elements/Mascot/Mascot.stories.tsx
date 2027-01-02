import { Mascot } from './Mascot';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/Mascot',
  component: Mascot,
} satisfies Meta<typeof Mascot>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const SideMenuSize: Story = {
  name: 'サイドメニューの大きさ',
  args: { size: 28 },
};
