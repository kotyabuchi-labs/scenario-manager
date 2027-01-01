import { LinkFailure } from './LinkFailure';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/LinkFailure',
  component: LinkFailure,
  args: {
    linkResult: { provider: 'google', section: 'account', status: 'failed' },
    section: 'account',
  },
} satisfies Meta<typeof LinkFailure>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Conflict: Story = {
  name: '別の登録で使われている',
  args: {
    linkResult: { provider: 'google', section: 'account', status: 'conflict' },
  },
};
