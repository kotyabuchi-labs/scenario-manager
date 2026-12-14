import { fn } from 'storybook/test';

import { ScreenshotField } from './ScreenshotField';

import type { Meta, StoryObj } from '@storybook/react';

// 1x1 の透明な PNG（プレビューの表示確認用）
const PNG_BYTES = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  ),
  (char) => char.charCodeAt(0),
);

const meta = {
  title: 'Blocks/FeedbackModal/ScreenshotField',
  component: ScreenshotField,
  args: {
    value: null,
    onChange: fn(),
    onReject: fn(),
    onPreparingChange: fn(),
    error: undefined,
    disabled: false,
  },
} satisfies Meta<typeof ScreenshotField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = { name: '未選択' };

export const Attached: Story = {
  name: '添付あり',
  args: {
    value: new File([PNG_BYTES], '募集一覧で何も出ない.png', {
      type: 'image/png',
    }),
  },
};

export const Rejected: Story = {
  name: '受け付けない形式',
  args: {
    error: {
      message: 'PNG・JPEG・WebP 形式の画像を選んでください',
    },
  },
};

export const Submitting: Story = {
  name: '送信中',
  args: {
    value: new File([PNG_BYTES], '募集一覧で何も出ない.png', {
      type: 'image/png',
    }),
    disabled: true,
  },
};
