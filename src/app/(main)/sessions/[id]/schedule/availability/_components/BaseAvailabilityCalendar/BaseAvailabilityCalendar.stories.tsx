import { useState } from 'react';
import { fn } from 'storybook/test';

import { calendarLegendItems } from '../calendarDays';
import { BaseAvailabilityCalendar } from './BaseAvailabilityCalendar';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/BaseAvailabilityCalendar',
  component: BaseAvailabilityCalendar,
  args: {
    title: 'スケジュールカレンダー',
    selectedDate: new Date('2026-12-12T00:00+09:00'),
    days: {
      '2026-12-12': {
        level: 0,
        lines: ['10:00〜13:00'],
        label: 'あなたのスケジュール1件 10:00〜13:00',
      },
    },
    legendItems: Object.values(calendarLegendItems.submit),
    legendLabel: 'スケジュールの凡例',
    onSelectDate: fn(),
  },
  render: function Render(args) {
    const [selectedDate, setSelectedDate] = useState(args.selectedDate);
    return (
      <BaseAvailabilityCalendar
        {...args}
        selectedDate={selectedDate}
        onSelectDate={(date) => {
          args.onSelectDate(date);
          setSelectedDate(date);
        }}
      />
    );
  },
} satisfies Meta<typeof BaseAvailabilityCalendar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Submit: Story = { name: '提出の凡例' };

export const Confirm: Story = {
  name: '確定の凡例',
  args: {
    title: '日程確定カレンダー',
    days: {
      '2026-12-12': {
        level: 3,
        caption: '4/4',
        label: '全員 必須参加者4/4人が参加可能',
      },
    },
    legendItems: Object.values(calendarLegendItems.confirm),
    legendLabel: '参加できる必須参加者の凡例',
  },
};
