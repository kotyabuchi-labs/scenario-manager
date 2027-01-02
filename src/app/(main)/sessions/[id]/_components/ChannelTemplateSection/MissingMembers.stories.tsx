import { MissingMembers } from './MissingMembers';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/MissingMembers',
  component: MissingMembers,
  args: {
    guildName: '週末TRPG部',
    notInGuild: ['ミナト', 'しおり'],
    notLinked: ['灯台守'],
  },
} satisfies Meta<typeof MissingMembers>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NotInGuild: Story = {
  name: 'サーバーに未参加だけ',
  args: { notLinked: [] },
};

export const NotLinked: Story = {
  name: 'Discord未連携だけ',
  args: { notInGuild: [] },
};

export const LongNames: Story = {
  name: '長い名前',
  args: {
    guildName: 'とても長い名前のサーバー'.repeat(6),
    notInGuild: ['とても長い名前の参加者'.repeat(6), 'しおり'],
  },
};
