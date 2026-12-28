import { FollowPersonRow } from './FollowPersonRow';

import type { Meta, StoryObj } from '@storybook/react';

const person = {
  userId: 'follow-amamiya',
  userName: 'amamiya',
  nickname: '雨宮',
  image: null,
};

const meta = {
  title: 'Pages/Users/詳細/Components/FollowPersonRow',
  component: FollowPersonRow,
  args: { person, canRemove: true, onRemove: () => {} },
  decorators: [
    (Story) => (
      <ul>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof FollowPersonRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: 'フォロワー' };

export const Following: Story = {
  name: 'フォロー中',
  args: { canRemove: false },
};

export const LongName: Story = {
  name: '長い名前',
  args: {
    person: {
      ...person,
      userName: 'very_long_user_name_for_layout_check',
      nickname:
        'とても長い名前の利用者が一覧の幅に収まるかを確かめるための表示名',
    },
  },
};
