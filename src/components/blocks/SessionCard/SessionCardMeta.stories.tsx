import { Clock, Users } from '@phosphor-icons/react/ssr';

import { SessionCardMeta } from './SessionCardMeta';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SessionCardMeta',
  component: SessionCardMeta,
  args: { icon: <Clock />, children: '20:00〜23:00' },
} satisfies Meta<typeof SessionCardMeta>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithScreenReaderLabel: Story = {
  name: '読み上げ用ラベルつき',
  args: {
    icon: <Users />,
    children: '3 / 4人',
    screenReaderLabel: '参加者',
  },
};
