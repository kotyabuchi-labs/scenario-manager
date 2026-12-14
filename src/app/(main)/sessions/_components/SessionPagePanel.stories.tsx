import { SessionPagePanel } from './SessionPagePanel';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/一覧/Components/SessionPagePanel',
  component: SessionPagePanel,
  args: {
    title: 'セッション',
    description: '参加・主催しているセッション',
    children: <p>参加予定のセッション</p>,
  },
} satisfies Meta<typeof SessionPagePanel>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '既定' };
export const Recruitment: Story = {
  name: '募集',
  args: { title: '募集', children: <p>募集中のセッション</p> },
};
