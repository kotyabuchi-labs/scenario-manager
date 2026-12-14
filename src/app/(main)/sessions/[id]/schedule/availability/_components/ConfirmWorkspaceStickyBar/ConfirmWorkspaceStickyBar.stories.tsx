import { fn } from 'storybook/test';

import { ConfirmWorkspaceStickyBar } from './ConfirmWorkspaceStickyBar';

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
  title: 'Pages/Sessions/日程の確定/Components/ConfirmWorkspaceStickyBar',
  component: ConfirmWorkspaceStickyBar,
  args: {
    timeBlocks,
    minPlaytimeMinutes: 360,
    primaryActionLabel: '日程を確定',
    sidebarToggleLabel: 'おすすめ (2)',
    cancelHref: '/sessions',
    onPrimaryAction: fn(),
    onToggleSidebar: fn(),
  },
} satisfies Meta<typeof ConfirmWorkspaceStickyBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const BelowMinimum: Story = {
  name: '最低時間未達',
  args: { minPlaytimeMinutes: 480 },
};

export const Empty: Story = {
  name: '空',
  args: { timeBlocks: [], primaryDisabled: true },
};

export const ConfirmError: Story = {
  name: '確定に失敗',
  args: { errorText: '日程を確定できませんでした。再度お試しください。' },
};
