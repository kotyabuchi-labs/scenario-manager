import { SessionLoadMore } from './SessionLoadMore';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/一覧/Components/SessionLoadMore',
  component: SessionLoadMore,
  args: { onClick: () => {} },
} satisfies Meta<typeof SessionLoadMore>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };
export const Loading: Story = { name: '読み込み中', args: { isLoading: true } };
export const Disabled: Story = { name: '無効', args: { disabled: true } };
