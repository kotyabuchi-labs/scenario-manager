import { useState } from 'react';
import { fn } from 'storybook/test';

import { ConfirmTimeBlocksPanel } from './ConfirmTimeBlocksPanel';

import type { Meta, StoryObj } from '@storybook/react';

const timeBlocks = [
  {
    startAt: '2026-03-15T13:00:00.000Z',
    endAt: '2026-03-15T16:00:00.000Z',
  },
  {
    startAt: '2026-03-16T18:00:00.000Z',
    endAt: '2026-03-16T22:00:00.000Z',
  },
];

const meta = {
  title: 'Pages/Sessions/日程の確定/Components/ConfirmTimeBlocksPanel',
  component: ConfirmTimeBlocksPanel,
  args: { timeBlocks, onRemoveTimeBlock: fn() },
} satisfies Meta<typeof ConfirmTimeBlocksPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  render: function Render(args) {
    const [blocks, setBlocks] = useState(args.timeBlocks);
    return (
      <ConfirmTimeBlocksPanel
        {...args}
        timeBlocks={blocks}
        onRemoveTimeBlock={(index) => {
          args.onRemoveTimeBlock(index);
          setBlocks((current) => current.filter((_, i) => i !== index));
        }}
      />
    );
  },
};

export const Empty: Story = { name: '空', args: { timeBlocks: [] } };

export const Pending: Story = { name: '保存中', args: { isPending: true } };
