import { EndedSessionDetailSkeleton } from './EndedSessionDetailSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/履歴の詳細/Components/EndedSessionDetailSkeleton',
  component: EndedSessionDetailSkeleton,
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof EndedSessionDetailSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
