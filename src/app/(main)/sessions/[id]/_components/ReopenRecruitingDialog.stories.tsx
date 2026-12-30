import { useArgs } from 'storybook/preview-api';
import { expect, fn, mocked, within } from 'storybook/test';

import { updateSessionPhaseAction } from '../actions';
import { ReopenRecruitingDialog } from './ReopenRecruitingDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/ReopenRecruitingDialog',
  component: ReopenRecruitingDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions/story' } },
  },
  args: {
    sessionId: '01HSESSION0000000000000001',
    expectedUpdatedAt: '2026-02-02T12:00:00Z',
    fullSeatLabel: null,
    onEditCapacity: fn(),
    open: true,
    onOpenChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <ReopenRecruitingDialog
        {...args}
        onOpenChange={(details) => {
          args.onOpenChange(details);
          updateArgs(details);
        }}
      />
    );
  },
} satisfies Meta<typeof ReopenRecruitingDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'mobile1' } },
};

export const Full: Story = {
  name: '席が埋まっている',
  args: { fullSeatLabel: '満席 4 / 4' },
};

const errorMessage = 'セッションの状態を変更できませんでした';

export const Pending: Story = {
  name: '送信中',
  beforeEach: () => {
    mocked(updateSessionPhaseAction).mockImplementationOnce(
      () => new Promise(() => {}),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const dialog = within(
      await within(canvasElement.ownerDocument.body).findByRole('alertdialog', {
        name: '募集を再開しますか？',
      }),
    );
    await userEvent.click(dialog.getByRole('button', { name: '再開する' }));
  },
};

export const Failed: Story = {
  name: '失敗',
  beforeEach: () => {
    mocked(updateSessionPhaseAction).mockResolvedValueOnce(
      err({ message: errorMessage }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const dialog = within(
      await within(canvasElement.ownerDocument.body).findByRole('alertdialog', {
        name: '募集を再開しますか？',
      }),
    );
    await userEvent.click(dialog.getByRole('button', { name: '再開する' }));
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      errorMessage,
    );
  },
};
