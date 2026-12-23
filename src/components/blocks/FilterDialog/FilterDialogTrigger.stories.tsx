import { Dialog } from '@ark-ui/react/dialog';

import { FilterDialogTrigger } from './FilterDialogTrigger';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/FilterDialogTrigger',
  component: FilterDialogTrigger,
  decorators: [
    (Story) => (
      <Dialog.Root modal={false}>
        <Story />
      </Dialog.Root>
    ),
  ],
  args: { activeFilterCount: 0 },
} satisfies Meta<typeof FilterDialogTrigger>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithActiveFilters: Story = {
  name: '条件あり',
  args: { activeFilterCount: 3 },
};
