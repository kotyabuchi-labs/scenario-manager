import { Spinner } from './spinner';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/Spinner',
  component: Spinner,
  tags: ['autodocs'],
  argTypes: {
    size: {
      control: 'select',
      options: ['xs', 'sm', 'md', 'lg', 'xl'],
    },
    loadingLabel: {
      control: 'text',
    },
  },
} satisfies Meta<typeof Spinner>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  args: {
    size: 'md',
    loadingLabel: 'Loading...',
  },
  render: (args) => <Spinner {...args} />,
};
