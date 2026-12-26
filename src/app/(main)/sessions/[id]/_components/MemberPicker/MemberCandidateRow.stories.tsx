import { mockUserSummaries } from '../../../memberSearch/__mocks__/userSummaries';
import { MemberCandidateRow } from './MemberCandidateRow';

import type { Meta, StoryObj } from '@storybook/react';

const [user] = mockUserSummaries;
if (!user) throw new Error('候補の見本がありません');

const meta = {
  title: 'Pages/Sessions/詳細/Components/MemberCandidateRow',
  component: MemberCandidateRow,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { user, status: null, isSelected: false },
} satisfies Meta<typeof MemberCandidateRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Selected: Story = { name: '選択中', args: { isSelected: true } };

export const Unavailable: Story = {
  name: '選べない人',
  args: { status: '参加中' },
};
