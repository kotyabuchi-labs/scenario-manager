import { TonePicker } from './TonePicker';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/TonePicker',
  component: TonePicker,
  args: { labelId: 'tone-picker-label' },
  render: (args) => (
    <>
      <h2 id={args.labelId}>配色</h2>
      <TonePicker {...args} />
    </>
  ),
} satisfies Meta<typeof TonePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 選ぶと Storybook のプレビュー全体の配色も切り替わる */
export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
