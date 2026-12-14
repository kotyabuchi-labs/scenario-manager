import { fn } from 'storybook/test';

import { FilterOptionCheckbox } from './FilterOptionCheckbox';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/FilterOptionCheckbox',
  component: FilterOptionCheckbox,
  args: { name: 'グロ', state: 'none', onChange: fn() },
} satisfies Meta<typeof FilterOptionCheckbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unspecified: Story = { name: '指定なし' };
export const Included: Story = { name: '指定あり', args: { state: 'include' } };
export const Excluded: Story = { name: '除外', args: { state: 'exclude' } };
