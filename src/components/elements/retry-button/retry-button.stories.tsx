import { RetryButton } from './retry-button';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
  title: 'Elements/RetryButton',
  component: RetryButton,
} satisfies Meta<typeof RetryButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Loading: Story = { name: '再取得中', args: { loading: true } };
export const Outline: Story = {
  name: '枠線',
  args: { variant: 'outline', status: 'secondary' },
};
