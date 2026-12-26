import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

import { mockUserSummaries } from '../../../memberSearch/__mocks__/userSummaries';
import { MemberCandidates } from './MemberCandidates';

import type { Meta, StoryObj } from '@storybook/react';

const candidates = mockUserSummaries.map((user) => ({ user, status: null }));

const meta = {
  title: 'Pages/Sessions/詳細/Components/MemberCandidates',
  component: MemberCandidates,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { candidates, selectedUserId: null, onSelect: fn() },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <MemberCandidates
        {...args}
        onSelect={(selectedUserId) => {
          args.onSelect(selectedUserId);
          updateArgs({ selectedUserId });
        }}
      />
    );
  },
} satisfies Meta<typeof MemberCandidates>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Selected: Story = {
  name: '選択中',
  args: { selectedUserId: mockUserSummaries[0]?.user_id ?? null },
};

/** 参加中・申請中の人は選べない。 */
export const Unavailable: Story = {
  name: '選べない人',
  args: {
    candidates: candidates.map(({ user }, index) => ({
      user,
      status: ['参加中', '申請中'][index] ?? null,
    })),
  },
};

export const LongName: Story = {
  name: '長い名前',
  args: {
    candidates: candidates.map(({ user }) => ({
      user: { ...user, nickname: `${user.nickname}の`.repeat(20) },
      status: '参加中',
    })),
  },
};
