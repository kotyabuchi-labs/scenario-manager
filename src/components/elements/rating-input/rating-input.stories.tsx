import { useState } from 'react';

import { RatingInput } from './rating-input';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/RatingInput',
  component: RatingInput,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
  args: { label: '評価', value: null, onChange: () => {} },
  render: (args) => {
    const [value, setValue] = useState(args.value);
    return <RatingInput {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof RatingInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Rated: Story = { name: '評価あり', args: { value: 4 } };
