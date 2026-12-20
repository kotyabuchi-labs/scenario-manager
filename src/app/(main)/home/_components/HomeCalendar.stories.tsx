import { userEvent, within } from 'storybook/test';

import { mockCalendarDates, mockHomeDate } from './_mocks';
import { HomeCalendar } from './HomeCalendar';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Home/ホーム/Components/HomeCalendar',
  component: HomeCalendar,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <BrowsePanel layout="filter">
        <Story />
      </BrowsePanel>
    ),
  ],
  args: {
    today: mockHomeDate,
    markedDates: mockCalendarDates.map(({ scheduleDate }) => scheduleDate),
  },
} satisfies Meta<typeof HomeCalendar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const PreviousMonth: Story = {
  name: '前の月に移動',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '前の月' }));
  },
};

export const LoadError: Story = {
  name: '読み込み失敗',
  args: { markedDates: null },
};
