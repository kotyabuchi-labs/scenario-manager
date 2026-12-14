import { SessionSchedule } from './SessionSchedule';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SessionSchedule',
  component: SessionSchedule,
} satisfies Meta<typeof SessionSchedule>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MultipleDates: Story = {
  name: '複数日程',
  args: {
    rows: [
      {
        date: '2026-11-01',
        startTime: '20:00',
        endTime: '23:00',
        endDate: null,
      },
      { date: '2026-11-02', startTime: '20:00', endTime: null, endDate: null },
      { date: '2026-11-03', startTime: null, endTime: '18:00', endDate: null },
      { date: '2026-11-04', startTime: null, endTime: null, endDate: null },
    ],
  },
};
export const Empty: Story = { name: '空', args: { rows: [] } };

export const DetailDates: Story = {
  name: '日程の詳細',
  args: {
    ...MultipleDates.args,
    rows: MultipleDates.args.rows,
    size: 'detail',
  },
};
