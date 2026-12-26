import { fn } from 'storybook/test';

import { ReviewForm } from './ReviewForm';

import { Button } from '@/components/elements/button/button';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ReviewForm',
  component: ReviewForm,
  args: {
    initialValues: { rating: null, openComment: null, spoilerComment: null },
    onSubmit: fn(),
    children: <Button type="submit">投稿する</Button>,
  },
} satisfies Meta<typeof ReviewForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Filled: Story = {
  name: '入力済み',
  args: {
    initialValues: {
      rating: 4,
      openComment: '探索と会話を楽しめました。',
      spoilerComment: '終盤の選択肢の分岐が特に好みでした。',
    },
  },
};
