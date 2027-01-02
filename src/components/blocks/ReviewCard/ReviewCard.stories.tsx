import { expect, fn } from 'storybook/test';

import {
  reviewByAuthor,
  reviewForScenario,
  spoilerReviewForScenario,
} from './fixtures';
import { ReviewCard } from './ReviewCard';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ReviewCard',
  component: ReviewCard,
} satisfies Meta<typeof ReviewCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Scenario: Story = {
  name: 'シナリオ詳細',
  args: {
    ...reviewByAuthor,
    onToggleHidden: fn(),
  },
};

export const WithdrawnAuthor: Story = {
  name: 'シナリオ詳細（退会した利用者）',
  args: {
    ...reviewByAuthor,
    header: { ...reviewByAuthor.header, user: null },
    onToggleHidden: fn(),
  },
};

export const Own: Story = {
  name: 'シナリオ詳細（自分のレビュー）',
  args: { ...reviewByAuthor, isOwn: true, onEdit: fn(), onDelete: fn() },
};

export const OwnFromSession: Story = {
  name: '過去のセッション（自分のレビュー）',
  args: {
    ...reviewByAuthor,
    header: { kind: 'own' },
    isOwn: true,
    onEdit: fn(),
    onDelete: fn(),
  },
};

export const Profile: Story = {
  name: 'ユーザー詳細',
  args: reviewForScenario,
};

export const SpoilerHidden: Story = {
  name: 'ユーザー詳細（ネタバレ非表示）',
  args: spoilerReviewForScenario,
};

export const SpoilerRevealed: Story = {
  ...SpoilerHidden,
  name: 'ユーザー詳細（ネタバレ表示後）',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '表示する' }));
    await expect(canvas.getByText(/終盤のラジオの演出/)).toHaveFocus();
  },
};
