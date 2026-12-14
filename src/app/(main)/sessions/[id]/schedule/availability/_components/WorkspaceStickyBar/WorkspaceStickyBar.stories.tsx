import { fn } from 'storybook/test';

import { WorkspaceStickyBar } from './WorkspaceStickyBar';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/WorkspaceStickyBar',
  component: WorkspaceStickyBar,
  args: {
    summary: <span>合計 7時間 / 2件</span>,
    primaryActionLabel: '提出を保存',
    sidebarToggleLabel: '他の人のスケジュール',
    cancelHref: '/sessions',
    onPrimaryAction: fn(),
    onToggleSidebar: fn(),
  },
} satisfies Meta<typeof WorkspaceStickyBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Saving: Story = {
  name: '保存中',
  args: { primaryActionLabel: '保存中...', primaryDisabled: true },
};

export const SaveError: Story = {
  name: '保存に失敗',
  args: {
    errorText: 'スケジュールを保存できませんでした。再度お試しください。',
  },
};
