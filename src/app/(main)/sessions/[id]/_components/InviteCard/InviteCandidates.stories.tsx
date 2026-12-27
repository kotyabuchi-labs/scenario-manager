import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

import { mockUserSummaries } from '../../../memberSearch/__mocks__/userSummaries';
import { InviteCandidates } from './InviteCandidates';

import type { Meta, StoryObj } from '@storybook/react';

const candidates = mockUserSummaries.map((user) => ({ user, status: null }));

const meta = {
  title: 'Pages/Sessions/詳細/Components/InviteCandidates',
  component: InviteCandidates,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: {
    label: 'フォロー中',
    candidates,
    selectedUserIds: [],
    onToggle: fn(),
  },
  render: function Render(args) {
    const [{ selectedUserIds }, updateArgs] =
      useArgs<Pick<typeof args, 'selectedUserIds'>>();

    return (
      <InviteCandidates
        {...args}
        onToggle={(user) => {
          args.onToggle(user);
          updateArgs({
            selectedUserIds: selectedUserIds.includes(user.user_id)
              ? selectedUserIds.filter((userId) => userId !== user.user_id)
              : [...selectedUserIds, user.user_id],
          });
        }}
      />
    );
  },
} satisfies Meta<typeof InviteCandidates>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Selected: Story = {
  name: '2人を選択中',
  args: {
    selectedUserIds: mockUserSummaries
      .slice(0, 2)
      .map(({ user_id }) => user_id),
  },
};

export const Unavailable: Story = {
  name: '選べない人',
  args: {
    candidates: candidates.map(({ user }, index) => ({
      user,
      status: ['参加中', '申請中', '招待済み'][index] ?? null,
    })),
  },
};
