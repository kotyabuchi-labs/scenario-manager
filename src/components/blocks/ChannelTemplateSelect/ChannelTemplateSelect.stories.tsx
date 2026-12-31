import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

import { ChannelTemplateSelect } from './ChannelTemplateSelect';

import { CHANNEL_TEMPLATE_PRESETS } from '@/lib/channelTemplates/presets';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ChannelTemplateSelect',
  component: ChannelTemplateSelect,
  args: {
    'aria-label': 'チャンネル構成',
    ownTemplates: [
      {
        templateId: '01J00000000000000000000002',
        name: 'いつもの CoC 卓',
        channels: CHANNEL_TEMPLATE_PRESETS.standard.channels,
      },
      {
        templateId: '01J00000000000000000000001',
        name: '密談多めの卓',
        channels: CHANNEL_TEMPLATE_PRESETS.simple.channels,
      },
    ],
    value: 'standard',
    onChange: fn(),
  },
  render: (args) => {
    const [, updateArgs] = useArgs();
    return (
      <ChannelTemplateSelect
        {...args}
        onChange={(value) => {
          args.onChange(value);
          updateArgs({ value });
        }}
      />
    );
  },
} satisfies Meta<typeof ChannelTemplateSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const NoOwnTemplates: Story = {
  name: '自分のテンプレートなし',
  args: { ownTemplates: [] },
};

export const OthersTemplate: Story = {
  name: 'ほかの主催者のテンプレート',
  args: {
    othersTemplate: {
      templateId: '01J00000000000000000000009',
      name: '密談多めの卓',
      ownerName: 'ミナ',
    },
    value: '01J00000000000000000000009',
  },
};
