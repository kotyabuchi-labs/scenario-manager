import { GoogleIcon } from './GoogleIcon';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/GoogleIcon',
  component: GoogleIcon,
} satisfies Meta<typeof GoogleIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Small: Story = { name: 'ボタンの中の大きさ', args: { size: 20 } };
