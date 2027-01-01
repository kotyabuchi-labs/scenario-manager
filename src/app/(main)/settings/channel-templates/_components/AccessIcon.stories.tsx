import { AccessIcon } from './AccessIcon';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/AccessIcon',
  component: AccessIcon,
  args: { access: 'write' },
} satisfies Meta<typeof AccessIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Read: Story = { name: '閲覧', args: { access: 'read' } };
export const Hidden: Story = { name: '非表示', args: { access: 'hidden' } };
