import { ElementSummary } from './ElementSummary';

import { FeedbackElementKinds } from '@/lib/feedbackElement';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/FeedbackElement/ElementSummary',
  component: ElementSummary,
  args: { label: '参加を申し込む', kind: FeedbackElementKinds.BUTTON.value },
} satisfies Meta<typeof ElementSummary>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

const longLabel = '途中参加歓迎のキャンペーン。'.repeat(8);

export const Truncated: Story = {
  name: '長い文言（省略）',
  args: { label: longLabel },
};

export const Wrapped: Story = {
  name: '長い文言（折り返し）',
  args: { label: longLabel, isWrapped: true },
};

export const WithoutLabel: Story = {
  name: '文言の無い要素',
  args: { label: null, kind: FeedbackElementKinds.AREA.value },
};
