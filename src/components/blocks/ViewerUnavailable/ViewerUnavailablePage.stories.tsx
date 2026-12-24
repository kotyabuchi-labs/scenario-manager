import { ViewerUnavailablePage } from './ViewerUnavailablePage';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ViewerUnavailablePage',
  component: ViewerUnavailablePage,
  args: { title: 'シナリオ登録' },
} satisfies Meta<typeof ViewerUnavailablePage>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
