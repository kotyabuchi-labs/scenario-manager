import { ViewerUnavailable } from './ViewerUnavailable';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ViewerUnavailable',
  component: ViewerUnavailable,
} satisfies Meta<typeof ViewerUnavailable>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
