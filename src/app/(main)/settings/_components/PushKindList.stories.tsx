import { fn } from 'storybook/test';

import { PushKindList } from './PushKindList';
import { NOTIFICATION_SAVE_FAILED_MESSAGE } from './schema';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/PushKindList',
  component: PushKindList,
  args: {
    enabled: {
      PARTICIPATION: true,
      SESSION_REQUEST: true,
      DATE_DECISION: true,
      SESSION_CHANGE: false,
      VIDEO: true,
      SESSION_DAY_BEFORE: true,
      SESSION_HOUR_BEFORE: true,
      SCHEDULE_NOT_SUBMITTED: true,
      APPLICATION: true,
      DATE_NOT_CONFIRMED: true,
      FEEDBACK: true,
    },
    saving: {},
    failures: {},
    onKindChange: fn(),
  },
} satisfies Meta<typeof PushKindList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const Failed: Story = {
  name: '保存失敗',
  args: { failures: { APPLICATION: NOTIFICATION_SAVE_FAILED_MESSAGE } },
};
