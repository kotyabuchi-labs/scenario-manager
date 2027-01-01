import { exampleDeletions } from '../__mocks__/deletionMocks';
import { FeedbackDeletionCard } from './FeedbackDeletionCard';

import type { Meta, StoryObj } from '@storybook/react';

const [deletion, , withdrawn] = exampleDeletions;
if (!deletion || !withdrawn) throw new Error('削除の記録の例が足りません');

const meta = {
  title: 'Pages/Feedback/削除の記録/Components/FeedbackDeletionCard',
  component: FeedbackDeletionCard,
  parameters: { layout: 'padded' },
  args: { deletion },
} satisfies Meta<typeof FeedbackDeletionCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Withdrawn: Story = {
  name: '投稿者が退会した',
  args: { deletion: { ...withdrawn, moderator: null } },
};
export const LongText: Story = {
  name: '長文',
  args: {
    deletion: {
      ...deletion,
      title: '長い題名'.repeat(25),
      description: '長い詳細の文です。\n'.repeat(40),
      reason: '長い理由の文です。'.repeat(50),
      moderator: { nickname: '長い名前'.repeat(12) },
    },
  },
};
export const LongTextMobile: Story = {
  ...LongText,
  name: '長文（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
