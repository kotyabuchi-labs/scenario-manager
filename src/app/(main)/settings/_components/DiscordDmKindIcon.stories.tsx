import { DiscordDmKindIcon } from './DiscordDmKindIcon';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/DiscordDmKindIcon',
  component: DiscordDmKindIcon,
  args: { kind: 'SESSION_DAY_BEFORE' },
} satisfies Meta<typeof DiscordDmKindIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DayBefore: Story = { name: '開始の前日' };
export const HourBefore: Story = {
  name: '開始の1時間前',
  args: { kind: 'SESSION_HOUR_BEFORE' },
};
export const NotSubmitted: Story = {
  name: 'スケジュールの未提出',
  args: { kind: 'SCHEDULE_NOT_SUBMITTED' },
};
export const NotConfirmed: Story = {
  name: '日程の確定待ち',
  args: { kind: 'DATE_NOT_CONFIRMED' },
};
