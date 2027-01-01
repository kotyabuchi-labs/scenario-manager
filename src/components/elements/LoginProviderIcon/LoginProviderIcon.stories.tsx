import { LoginProviderIcon } from './LoginProviderIcon';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/LoginProviderIcon',
  component: LoginProviderIcon,
  args: { provider: 'discord' },
} satisfies Meta<typeof LoginProviderIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Discord: Story = { name: 'Discord' };

export const Google: Story = { name: 'Google', args: { provider: 'google' } };
