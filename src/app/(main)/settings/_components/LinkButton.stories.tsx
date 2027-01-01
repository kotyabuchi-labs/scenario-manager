import { LinkButton } from './LinkButton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/LinkButton',
  component: LinkButton,
  args: {
    provider: 'discord',
    isStarting: false,
    hasFailed: false,
    onClick: () => {},
  },
} satisfies Meta<typeof LinkButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Starting: Story = {
  name: '認証の画面を開いている',
  args: { isStarting: true },
};

export const Failed: Story = { name: '連携失敗', args: { hasFailed: true } };
