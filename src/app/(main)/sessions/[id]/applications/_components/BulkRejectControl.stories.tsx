import { expect, fn, screen, userEvent, within } from 'storybook/test';

import { BulkRejectControl } from './BulkRejectControl';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/参加申請管理/Components/BulkRejectControl',
  component: BulkRejectControl,
  args: {
    sessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
    pendingCount: 4,
    isReviewing: false,
    onSubmitStart: fn(),
    onStart: fn(),
    onSucceeded: fn(),
    onFailed: fn(),
  },
} satisfies Meta<typeof BulkRejectControl>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 押すと、件数と理由の欄を示す確認が開く。 */
export const Default: Story = { name: '既定' };

/** 理由を書いた確認。閉じて開き直しても、書いた理由は残る。 */
export const Confirming: Story = {
  name: '確認で理由を入力',
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', {
        name: '承認待ちをすべて拒否する',
      }),
    );
    const reason = await screen.findByRole('textbox', { name: '拒否の理由' });
    await userEvent.type(reason, '日程が合わないため');
    await expect(screen.getByText('9 / 200文字')).toBeVisible();
  },
};

export const MobileConfirming: Story = {
  ...Confirming,
  name: '確認で理由を入力（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/** 1件ずつの承認・拒否の応答を待つ間。押しても確認を開かない。 */
export const Reviewing: Story = {
  name: '個別の応答待ち',
  args: { isReviewing: true },
};

/** 承認待ちが無いか、応答を待つ間。ボタンを出さない。 */
export const NoPending: Story = {
  name: '承認待ちなし',
  args: { pendingCount: 0 },
};
