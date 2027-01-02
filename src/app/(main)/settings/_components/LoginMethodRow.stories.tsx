import { LoginMethodRow } from './LoginMethodRow';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/LoginMethodRow',
  component: LoginMethodRow,
  decorators: [
    (Story) => (
      <ul>
        <Story />
      </ul>
    ),
  ],
  args: {
    isLinkStarting: false,
    provider: 'google',
    method: { accountName: 'akane@example.com' },
    linkResult: null,
    onLink: () => {},
  },
} satisfies Meta<typeof LoginMethodRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NoAccountName: Story = {
  name: 'アカウント名なし',
  args: { method: { accountName: null } },
};

export const Unlinked: Story = { name: '未連携', args: { method: null } };

export const LinkFailed: Story = {
  name: '連携失敗',
  args: {
    method: null,
    linkResult: { provider: 'google', section: 'account', status: 'failed' },
  },
};
