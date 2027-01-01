import { expect, fn, screen, userEvent } from 'storybook/test';

import { ReviewFormDialog } from './ReviewFormDialog';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/ReviewFormDialog',
  component: ReviewFormDialog,
  parameters: { layout: 'fullscreen' },
  args: {
    open: true,
    onClose: fn(),
    scenarioName: '海辺の町の怪奇譚',
    isEditing: false,
    initialValues: { rating: null, openComment: null, spoilerComment: null },
    onSubmit: fn(),
    error: null,
    submitRef: { current: null },
    onExitComplete: fn(),
  },
} satisfies Meta<typeof ReviewFormDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };

export const Mobile: Story = { name: 'スマホ', globals: mobile };

export const Editing: Story = {
  name: '編集',
  args: {
    isEditing: true,
    initialValues: {
      rating: 4,
      openComment: '探索と会話を楽しめました。',
      spoilerComment: '終盤の選択肢の分岐が特に好みでした。',
    },
  },
};

export const SaveFailed: Story = {
  name: '保存に失敗',
  args: {
    ...Editing.args,
    isEditing: false,
    error: 'レビューを保存できませんでした',
  },
};

export const ResultUnknown: Story = {
  name: '保存の結果が分からない',
  args: {
    ...SaveFailed.args,
    error: 'サーバーに接続できず、レビューを保存できたか確認できませんでした',
  },
};

export const ResultUnknownMobile: Story = {
  ...ResultUnknown,
  name: '保存の結果が分からない（スマホ）',
  globals: mobile,
};

export const TooLong: Story = {
  name: '文字数の上限を超えた入力',
  args: {
    initialValues: {
      rating: null,
      openComment: 'あ'.repeat(2001),
      spoilerComment: null,
    },
  },
  play: async () => {
    await userEvent.click(
      await screen.findByRole('button', { name: '投稿する' }),
    );
    await expect(
      await screen.findByText('公開コメントは2000文字以内で入力してください'),
    ).toBeVisible();
  },
};
