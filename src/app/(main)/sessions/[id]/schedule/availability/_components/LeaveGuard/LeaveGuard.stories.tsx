import Link from 'next/link';
import { expect, screen, userEvent, within } from 'storybook/test';

import { MoveTracker } from '../../../../../../../../../.storybook/components/MoveTracker';
import { LeaveGuard } from './LeaveGuard';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/LeaveGuard',
  component: LeaveGuard,
  parameters: { nextjs: { appDirectory: true } },
  args: { isDirty: true },
  render: (args) => (
    <MoveTracker>
      <Link href="/sessions">セッション一覧へ</Link>
      <LeaveGuard {...args} />
    </MoveTracker>
  ),
} satisfies Meta<typeof LeaveGuard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 変更があるままリンクを押すと、移る前に確認が出る。 */
export const Default: Story = {
  name: '既定',
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('link'));
    await expect(
      await screen.findByRole('alertdialog', {
        name: '保存していない変更があります',
      }),
    ).toBeVisible();
  },
};

export const Saved: Story = { name: '変更なし', args: { isDirty: false } };
