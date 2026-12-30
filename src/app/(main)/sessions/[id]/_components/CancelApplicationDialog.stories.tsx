import { useArgs } from 'storybook/preview-api';
import { expect, fn, mocked, within } from 'storybook/test';

import { cancelApplicationAction } from '../actions';
import { CancelApplicationDialog } from './CancelApplicationDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/CancelApplicationDialog',
  component: CancelApplicationDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  args: {
    sessionId: '01HSESSION0000000000000001',
    open: true,
    onCancel: cancelApplicationAction,
    onOpenChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <CancelApplicationDialog
        {...args}
        onOpenChange={(details) => {
          args.onOpenChange(details);
          updateArgs({ open: details.open });
        }}
      />
    );
  },
} satisfies Meta<typeof CancelApplicationDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * デフォルト表示。確認メッセージ + 取り消しボタン。
 */
export const Default: Story = { name: '既定' };

export const Failed: Story = {
  name: '失敗',
  beforeEach: () => {
    mocked(cancelApplicationAction).mockResolvedValueOnce(
      err({ message: '参加申請を取り消せませんでした' }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'alertdialog',
      { name: '参加申請を取り消しますか？' },
    );

    await userEvent.click(
      within(dialog).getByRole('button', { name: '申請を取り消す' }),
    );
    await expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      '参加申請を取り消せませんでした',
    );
  },
};
