import { ElementSummary } from './ElementSummary';

import { FeedbackElementKinds } from '@/lib/feedbackElement';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/FeedbackModal/ElementSummary',
  component: ElementSummary,
  args: { label: '参加を申し込む', kind: FeedbackElementKinds.BUTTON.value },
} satisfies Meta<typeof ElementSummary>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithoutLabel: Story = {
  name: '文言の無い要素',
  args: { label: null, kind: FeedbackElementKinds.AREA.value },
};
