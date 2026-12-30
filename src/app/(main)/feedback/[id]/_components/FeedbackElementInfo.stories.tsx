import { spyOn, userEvent, within } from 'storybook/test';

import { mockFeedbackElement } from '../../__mocks__/feedbackDetailMocks';
import { FeedbackElementInfo } from './FeedbackElementInfo';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/FeedbackElementInfo',
  component: FeedbackElementInfo,
  parameters: { layout: 'padded' },
  args: { element: mockFeedbackElement, pickedAt: '2026-12-20T05:03:00Z' },
} satisfies Meta<typeof FeedbackElementInfo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

const pressCopy: Story['play'] = async ({ canvasElement }) => {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: 'CSS セレクタをコピー' }),
  );
};

export const Copied: Story = {
  name: 'コピー後',
  beforeEach: () => {
    spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  },
  play: pressCopy,
};

export const CopyFailed: Story = {
  name: 'コピー失敗',
  beforeEach: () => {
    spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new DOMException('拒否', 'NotAllowedError'),
    );
  },
  play: pressCopy,
};

export const ImageLoadError: Story = {
  name: '画像の読み込み失敗',
  args: {
    element: { ...mockFeedbackElement, imageUrl: 'data:image/png;base64,' },
  },
};

export const WithoutImage: Story = {
  name: '見た目の画像なし',
  args: { element: { ...mockFeedbackElement, imageUrl: null } },
};

export const WithoutLabel: Story = {
  name: '文言なし',
  args: { element: { ...mockFeedbackElement, label: null, kind: 'IMAGE' } },
};

export const LongText: Story = {
  name: '長い文言とセレクタ',
  args: {
    element: {
      ...mockFeedbackElement,
      label: '途中参加歓迎のキャンペーン。'.repeat(5),
      selector: `main > ${'div:nth-of-type(2) > '.repeat(20)}a`,
    },
  },
};
