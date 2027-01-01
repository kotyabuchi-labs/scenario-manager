import { NotificationKindIcon } from './NotificationKindIcon';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/NotificationKindIcon',
  component: NotificationKindIcon,
  args: { kind: 'SESSION_DAY_BEFORE' },
} satisfies Meta<typeof NotificationKindIcon>;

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
export const Participation: Story = {
  name: '参加・招待',
  args: { kind: 'PARTICIPATION' },
};
export const SessionChange: Story = {
  name: 'シナリオ・GMの変更',
  args: { kind: 'SESSION_CHANGE' },
};
export const Video: Story = {
  name: 'プレイ動画の登録',
  args: { kind: 'VIDEO' },
};
export const Feedback: Story = {
  name: 'フィードバック',
  args: { kind: 'FEEDBACK' },
};
