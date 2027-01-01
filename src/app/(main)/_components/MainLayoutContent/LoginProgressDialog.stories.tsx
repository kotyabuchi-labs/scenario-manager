import { LoginProgressDialog } from './LoginProgressDialog';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Layouts/LoginProgressDialog',
  component: LoginProgressDialog,
  parameters: { layout: 'fullscreen' },
  args: { provider: 'discord', isMoving: false, onCancel: () => {} },
} satisfies Meta<typeof LoginProgressDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Waiting: Story = { name: '認証を待っている' };

export const Moving: Story = {
  name: '画面を切り替えている',
  args: { isMoving: true },
};

export const WaitingGoogle: Story = {
  name: 'Googleの認証を待っている',
  args: { provider: 'google' },
};
