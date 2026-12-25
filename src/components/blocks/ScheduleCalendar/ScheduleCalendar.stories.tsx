import { useState } from 'react';

import { ScheduleCalendar } from './ScheduleCalendar';
import { calendar_storyContainer } from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ScheduleCalendar',
  component: ScheduleCalendar,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
  decorators: [
    (Story) => (
      <div className={calendar_storyContainer}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ScheduleCalendar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  args: {
    selectedDates: [new Date('2026-12-06T00:00+09:00')],
    onSelect: () => {},
    disabled: [],
    days: {
      '2026-12-06': {
        level: 0,
        lines: ['19:00〜21:00', '22:00〜23:30'],
        caption: '他2人が参加可能',
        label: '自分のスケジュール2件、他2人が参加可能',
      },
      '2026-12-07': {
        level: 1,
        caption: '1/4',
        label: '1人以上。必須参加者4人中1人が参加可能',
      },
      '2026-12-08': {
        level: 2,
        caption: '2/4',
        label: '半数以上。必須参加者4人中2人が参加可能',
      },
      '2026-12-09': {
        level: 3,
        caption: '4/4',
        label: '全員。必須参加者4人中4人が参加可能',
      },
    },
  },
  render: (args) => {
    const [selectedDates, setSelectedDates] = useState(args.selectedDates);

    return (
      <ScheduleCalendar
        {...args}
        selectedDates={selectedDates}
        onSelect={setSelectedDates}
      />
    );
  },
};
