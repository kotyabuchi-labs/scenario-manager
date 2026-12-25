import { mocked, userEvent, within } from 'storybook/test';

import { endedSessionViews } from '../__mocks__/endedSessionView';
import { SessionReviewSection } from './SessionReviewSection';

import { createReviewAction } from '@/app/(main)/scenarios/[id]/actions';
import { REVIEW_SAVE_ERROR_MESSAGE } from '@/app/(main)/scenarios/[id]/messages';
import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const { completed, reviewed } = endedSessionViews;

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/SessionReviewSection',
  component: SessionReviewSection,
  args: {
    scenarioId: completed.scenario.scenarioId,
    currentUserId: completed.currentUserId,
    ownReview: completed.ownReview,
  },
} satisfies Meta<typeof SessionReviewSection>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };

export const Mobile: Story = { name: 'スマホ', globals: mobile };

export const NotPlayed: Story = {
  name: 'プレイ済みにしていない',
  args: { ownReview: { ...completed.ownReview, isPlayed: false } },
};

export const Reviewed: Story = {
  name: '投稿済み',
  args: { ownReview: reviewed.ownReview },
};

export const Editing: Story = {
  ...Reviewed,
  name: '編集',
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', {
        name: '自分のレビューを編集',
      }),
    );
  },
};

export const SaveFailed: Story = {
  name: '保存に失敗',
  beforeEach: () => {
    mocked(createReviewAction).mockResolvedValue(
      err({ message: REVIEW_SAVE_ERROR_MESSAGE }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(
      canvas.getByRole('textbox', { name: /公開コメント/ }),
      'もう一度遊びたい',
    );
    await userEvent.click(canvas.getByRole('button', { name: '投稿する' }));
    await canvas.findByRole('alert');
  },
};
