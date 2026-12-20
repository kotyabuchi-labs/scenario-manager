import { fn } from 'storybook/test';

import { MemberListItem } from './MemberListItem';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/作成/Components/MemberListItem',
  component: MemberListItem,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  args: {
    onRoleChange: fn(),
    onRemove: fn(),
  },
  decorators: [
    (Story) => (
      <ul>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof MemberListItem>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * プレイヤーとして追加されたメンバー
 */
export const Player: Story = {
  name: 'プレイヤー',
  args: {
    user: {
      user_id: '01HTESTUSER00000001AAA',
      user_name: 'taro_trpg',
      nickname: '太郎',
      image: null,
    },
    role: 'PLAYER',
  },
};

/**
 * 観戦者として追加されたメンバー
 */
export const Spectator: Story = {
  name: '観戦者',
  args: {
    user: {
      user_id: '01HTESTUSER00000002BBB',
      user_name: 'hanako_dice',
      nickname: '花子',
      image: null,
    },
    role: 'SPECTATOR',
  },
};
