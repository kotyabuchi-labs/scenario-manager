import { fn } from 'storybook/test';

import { SubmitWorkspaceStickyBar } from './SubmitWorkspaceStickyBar';

import type { Meta, StoryObj } from '@storybook/react';

const timeBlocks = [
  {
    startAt: '2026-03-15T13:00:00.000Z',
    endAt: '2026-03-15T16:00:00.000Z',
  },
  {
    startAt: '2026-03-16T18:00:00.000Z',
    endAt: '2026-03-16T22:00:00.000Z',
  },
];

const meta = {
  title:
    'Pages/Sessions/スケジュールの提出/Components/SubmitWorkspaceStickyBar',
  component: SubmitWorkspaceStickyBar,
  args: {
    timeBlocks,
    primaryActionLabel: '提出を保存',
    sidebarToggleLabel: '他の人のスケジュール',
    cancelHref: '/sessions',
    onPrimaryAction: fn(),
    onToggleSidebar: fn(),
  },
} satisfies Meta<typeof SubmitWorkspaceStickyBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '既定',
  args: { statusText: '未保存の変更があります' },
};

export const Empty: Story = {
  name: '空',
  args: { timeBlocks: [], statusText: '未提出', primaryDisabled: true },
};

export const SaveError: Story = {
  name: '保存に失敗',
  args: {
    errorText: 'スケジュールを保存できませんでした。再度お試しください。',
  },
};
