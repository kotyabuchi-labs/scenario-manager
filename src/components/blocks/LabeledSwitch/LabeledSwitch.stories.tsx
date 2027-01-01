import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';

import { LabeledSwitch } from './LabeledSwitch';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/LabeledSwitch',
  component: LabeledSwitch,
  args: {
    label: '通知を受け取る',
    checked: false,
    onCheckedChange: fn(),
  },
  render: (args) => {
    const [, updateArgs] = useArgs();

    return (
      <LabeledSwitch
        {...args}
        onCheckedChange={(details) => {
          args.onCheckedChange(details);
          updateArgs({ checked: details.checked });
        }}
      />
    );
  },
} satisfies Meta<typeof LabeledSwitch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default = {
  name: '既定',
  args: { description: '参加しているセッションに更新があるとお知らせします' },
} satisfies Story;

export const On: Story = {
  name: 'オン',
  args: { ...Default.args, checked: true },
};

export const NoDescription: Story = {
  name: '補足なし',
};

export const Disabled: Story = {
  name: '押せない',
  args: { ...Default.args, disabled: true },
};

export const ReadOnly: Story = {
  name: '保存を待つ間',
  args: { ...Default.args, checked: true, readOnly: true },
};

export const LongLabel = {
  name: '長い名前',
  args: {
    ...Default.args,
    label: '参加しているセッションの日程が決まったときに通知を受け取る',
  },
} satisfies Story;

export const Mobile: Story = {
  name: '長い名前（スマホ）',
  args: LongLabel.args,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
