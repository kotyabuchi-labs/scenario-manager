import { useArgs } from 'storybook/preview-api';
import { expect, fn, mocked, within } from 'storybook/test';

import { withdrawFromSessionAction } from '../actions';
import { WithdrawDialog } from './WithdrawDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/WithdrawDialog',
  component: WithdrawDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  args: {
    sessionId: '01HSESSION0000000000000001',
    open: true,
    onOpenChange: fn(),
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <WithdrawDialog
        {...args}
        onOpenChange={(details) => {
          args.onOpenChange(details);
          updateArgs(details);
        }}
      />
    );
  },
} satisfies Meta<typeof WithdrawDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * デフォルト表示。警告ボックス + 辞退理由（必須）フォーム + 文字数カウンター。
 */
export const Default: Story = { name: '既定' };

/** GM が辞退するとき。GM がいなくなることを知らせる。 */
export const Keeper: Story = {
  name: 'GM の辞退',
  args: { isLastKeeper: true },
};

/** 参加している作成者が辞退するとき。辞退しても管理を続けられることを知らせる。 */
export const Creator: Story = {
  name: '作成者の辞退',
  args: { isCreator: true },
};

const errorMessage =
  '辞退できませんでした。時間をおいてもう一度お試しください。';

/** 送信に失敗し、入力内容を残してエラーを表示する。 */
export const SubmitFailed: Story = {
  name: '送信失敗',
  beforeEach: () => {
    mocked(withdrawFromSessionAction).mockResolvedValueOnce(
      err({ message: errorMessage }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    const dialog = within(
      await page.findByRole('dialog', { name: 'セッションから辞退しますか？' }),
    );
    const reason = dialog.getByRole('textbox', { name: '辞退の理由' });
    const reasonText = '体調不良のため、参加が難しくなりました。';
    await userEvent.type(reason, reasonText);
    await userEvent.click(dialog.getByRole('button', { name: '辞退する' }));
    const alert = await dialog.findByRole('alert');
    await expect(alert).toHaveTextContent(errorMessage);
    await expect(reason).toHaveValue(reasonText);
  },
};
