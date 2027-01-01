import { ManagerOnlyBadge } from './ManagerOnlyBadge';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ManagerOnlyBadge',
  component: ManagerOnlyBadge,
} satisfies Meta<typeof ManagerOnlyBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
