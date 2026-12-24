import { createRef } from 'react';
import { fn } from 'storybook/test';

import { PickerGuide } from './PickerGuide';

import { FeedbackElementKinds } from '@/lib/feedbackElement';

import type { Meta, StoryObj } from '@storybook/react';

const candidate = {
  label: '参加を申し込む',
  kind: FeedbackElementKinds.BUTTON.value,
  selector: 'body > main > button',
  positionX: 40,
  positionY: 120,
  width: 160,
  height: 44,
};
const smartphone = { viewport: { value: 'smartphone390', isRotated: false } };

const meta = {
  title: 'Blocks/FeedbackModal/PickerGuide',
  component: PickerGuide,
  parameters: { layout: 'fullscreen' },
  args: {
    candidate: null,
    onConfirm: fn(),
    onCancel: fn(),
    cancelButtonRef: createRef<HTMLButtonElement>(),
  },
} satisfies Meta<typeof PickerGuide>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = { name: 'スマホ', globals: smartphone };

export const CandidateMobile: Story = {
  name: '選ぶ前の確認（スマホ）',
  args: { candidate },
  globals: smartphone,
};

export const LongLabelMobile: Story = {
  name: '長い文言の確認（スマホ）',
  args: {
    candidate: { ...candidate, label: '海辺の町で起きた事件を'.repeat(7) },
  },
  globals: smartphone,
};

export const WithoutLabelMobile: Story = {
  name: '文言の無い要素の確認（スマホ）',
  args: {
    candidate: {
      ...candidate,
      label: null,
      kind: FeedbackElementKinds.AREA.value,
    },
  },
  globals: smartphone,
};
