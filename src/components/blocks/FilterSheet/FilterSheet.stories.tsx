import { useState } from 'react';
import { fn } from 'storybook/test';

import { FilterSheet } from './FilterSheet';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/FilterSheet',
  component: FilterSheet,
} satisfies Meta<typeof FilterSheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  args: {
    activeFilterCount: 1,
    totalCount: 12,
    open: false,
    onOpenChange: fn(),
    children: (
      <label>
        <input type="checkbox" defaultChecked /> 募集中
      </label>
    ),
  },
  render: function Render(args) {
    const [open, setOpen] = useState(args.open);
    return (
      <FilterSheet
        {...args}
        open={open}
        onOpenChange={(open) => {
          setOpen(open);
          args.onOpenChange(open);
        }}
      />
    );
  },
};
