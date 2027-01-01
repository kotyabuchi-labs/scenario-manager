import { useArgs } from 'storybook/preview-api';
import { expect, fn, mocked, within } from 'storybook/test';

import { cancelSessionAction } from '../actions';
import { CancelSessionDialog } from './CancelSessionDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/CancelSessionDialog',
  component: CancelSessionDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  args: {
    sessionId: '01HSESSION0000000000000001',
    sessionName: '週末CoC7版セッション',
    open: true,
    onOpenChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <CancelSessionDialog
        {...args}
        onOpenChange={(details) => {
          args.onOpenChange(details);
          updateArgs({ open: details.open });
        }}
      />
    );
  },
} satisfies Meta<typeof CancelSessionDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * 確認の言葉が未入力の状態。
 */
export const Default: Story = { name: '既定' };

/** 取り消しの実行が可能になった状態。 */
export const ConfirmTextEntered = {
  name: '確認の言葉を入力済み',
  play: async ({ canvasElement, userEvent }) => {
    const dialog = within(
      await within(canvasElement.ownerDocument.body).findByRole('alertdialog', {
        name: 'セッションを取り消しますか？',
      }),
    );
    await userEvent.type(
      dialog.getByRole('textbox', {
        name: '確認のため「取り消す」と入力してください',
      }),
      '取り消す',
    );
    await expect(
      dialog.getByRole('button', { name: 'セッションを取り消す' }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  },
} satisfies Story;

export const Failed: Story = {
  name: '失敗',
  beforeEach: () => {
    mocked(cancelSessionAction).mockResolvedValueOnce(
      err({ message: 'セッションを取り消せませんでした' }),
    );
  },
  play: async (context) => {
    await ConfirmTextEntered.play(context);

    const dialog = within(
      await within(context.canvasElement.ownerDocument.body).findByRole(
        'alertdialog',
        { name: 'セッションを取り消しますか？' },
      ),
    );
    await context.userEvent.click(
      dialog.getByRole('button', { name: 'セッションを取り消す' }),
    );
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      'セッションを取り消せませんでした',
    );
  },
};

export const Unconfirmed: Story = {
  name: '結果が分からない',
  beforeEach: () => {
    mocked(cancelSessionAction).mockImplementation(() =>
      Promise.reject(new TypeError('Failed to fetch')),
    );
  },
  play: async (context) => {
    await ConfirmTextEntered.play(context);

    const dialog = within(
      await within(context.canvasElement.ownerDocument.body).findByRole(
        'alertdialog',
        { name: 'セッションを取り消しますか？' },
      ),
    );
    await context.userEvent.click(
      dialog.getByRole('button', { name: 'セッションを取り消す' }),
    );
    // 裏で送り直してから知らせる
    await expect(
      await dialog.findByText(
        'サーバーに接続できず、セッションを取り消せたか確認できませんでした',
        {},
        { timeout: 10_000 },
      ),
    ).toBeVisible();
  },
};
