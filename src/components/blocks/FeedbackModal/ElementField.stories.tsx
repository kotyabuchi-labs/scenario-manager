import { fn } from 'storybook/test';

import { ElementField } from './ElementField';

import { FeedbackElementKinds } from '@/lib/feedbackElement';

import type { Meta, StoryObj } from '@storybook/react';

const element = {
  label: '参加を申し込む',
  kind: FeedbackElementKinds.BUTTON.value,
  selector: 'body > main > article > button',
  positionX: 40,
  positionY: 120,
  width: 160,
  height: 44,
  image: null,
};

const meta = {
  title: 'Blocks/FeedbackModal/ElementField',
  component: ElementField,
  args: {
    value: null,
    isPreparing: false,
    statusId: 'element-status',
    onStart: fn(),
    onRemove: fn(),
    startButtonRef: null,
    removeButtonRef: null,
    disabled: false,
  },
} satisfies Meta<typeof ElementField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Preparing: Story = {
  name: '画像を準備中',
  args: { value: element, isPreparing: true },
};

export const WithImage: Story = {
  name: '選んだあと',
  loaders: [
    async () => {
      const response = await fetch('/storybook/scenario-umibe.jpg');
      return {
        image: new File([await response.blob()], 'element', {
          type: 'image/jpeg',
        }),
      };
    },
  ],
  render: (args, { loaded: { image } }) => (
    <ElementField {...args} value={{ ...element, image }} />
  ),
};

export const WithoutImage: Story = {
  name: '画像を作れなかったとき',
  args: { value: element },
};

export const WithoutLabel: Story = {
  name: '文言の無い要素',
  args: {
    value: { ...element, label: null, kind: FeedbackElementKinds.AREA.value },
  },
};

export const LongLabel: Story = {
  name: '長い文言',
  args: { value: { ...element, label: '海辺の町で起きた事件を'.repeat(7) } },
};
