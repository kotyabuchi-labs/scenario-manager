import { fn } from 'storybook/test';

import { RouteError } from './RouteError';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/RouteError',
  component: RouteError,
  args: { message: 'セッションの取得に失敗しました', onRetry: fn() },
} satisfies Meta<typeof RouteError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Pending: Story = { name: '再試行中', args: { pending: true } };
