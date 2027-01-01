import { useState } from 'react';
import { expect, fn, within } from 'storybook/test';

import { ConfirmDialog } from './ConfirmDialog';

import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Textarea } from '@/components/elements/textarea';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/ConfirmDialog',
  component: ConfirmDialog,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    open: true,
    onOpenChange: fn(),
    onConfirm: fn(),
  },
  render: function Render(args) {
    const [open, setOpen] = useState(args.open);

    return (
      <>
        <Button type="button" onClick={() => setOpen(true)}>
          確認を開く
        </Button>
        <ConfirmDialog
          {...args}
          open={open}
          onOpenChange={(details) => {
            setOpen(details.open);
            args.onOpenChange(details);
          }}
          onConfirm={() => {
            args.onConfirm();
            setOpen(false);
          }}
        />
      </>
    );
  },
} satisfies Meta<typeof ConfirmDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Positive: Story = {
  name: '進める操作',
  args: {
    tone: 'positive',
    title: '募集を締め切りますか？',
    description: '締め切ると、新しい参加申請を受け付けなくなります。',
    confirmLabel: '締め切る',
  },
};

const negativeArgs = {
  tone: 'negative',
  title: 'あかねさんの申請を拒否しますか？',
  description: '拒否したあとで取り消すことはできません。',
  confirmLabel: '拒否する',
} as const;

export const Negative: Story = { name: '断る・消す操作', args: negativeArgs };

const criticalArgs = {
  tone: 'critical',
  title: 'フィードバックを削除しますか？',
  description: '「検索条件を保存したい」を削除します。',
  warning: '関連する投票・コメントもすべて削除されます。',
  confirmText: '削除する',
  confirmLabel: '削除する',
} as const;

export const Critical: Story = {
  name: '重大な操作（未入力）',
  args: criticalArgs,
};

export const CriticalWithoutWarning: Story = {
  name: '重大な操作（補足なし）',
  args: { ...criticalArgs, warning: undefined },
};

export const CriticalConfirmed: Story = {
  name: '重大な操作（入力済み）',
  args: criticalArgs,
  play: async ({ canvasElement, userEvent }) => {
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'alertdialog',
      { name: criticalArgs.title },
    );
    await userEvent.type(
      within(dialog).getByRole('textbox', {
        name: `確認のため「${criticalArgs.confirmText}」と入力してください`,
      }),
      criticalArgs.confirmText,
    );
    await expect(
      within(dialog).getByRole('button', { name: criticalArgs.confirmLabel }),
    ).not.toHaveAttribute('aria-disabled');
  },
};

export const Pending: Story = {
  name: '送信中',
  args: { ...negativeArgs, pending: true },
};

export const WithError: Story = {
  name: '失敗の帯',
  args: {
    ...negativeArgs,
    error: '申請を拒否できませんでした',
  },
};

const sessionCancellationArgs = {
  tone: 'critical',
  title: 'セッションを取り消しますか？',
  description: (
    <>
      対象セッションは<strong>霧の向こうの灯台</strong>です。
    </>
  ),
  warning:
    'セッションは開催中止となり、状態が「中止」に変わります。入力した理由はセッションに記録されます。',
  confirmText: '取り消す',
  cancelLabel: '戻る',
  confirmLabel: 'セッションを取り消す',
  children: (
    <FormField id="confirmation-story-reason" label="取り消し理由（任意）">
      <Textarea
        id="confirmation-story-reason"
        rows={3}
        placeholder="急用のため開催を取り消します"
      />
    </FormField>
  ),
} as const;

export const CriticalWithReason: Story = {
  name: '重大な操作（理由の欄あり）',
  args: sessionCancellationArgs,
};

export const MobileSheet: Story = {
  name: 'シート（スマホ）',
  args: { ...sessionCancellationArgs, mobileSheet: true },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const Unconfirmed: Story = {
  name: '結果が不明',
  args: {
    ...sessionCancellationArgs,
    cancelLabel: '閉じる',
    confirmLabel: '一覧を確かめる',
    unconfirmed: true,
    error: 'セッションを取り消せたか確認できませんでした',
  },
};
