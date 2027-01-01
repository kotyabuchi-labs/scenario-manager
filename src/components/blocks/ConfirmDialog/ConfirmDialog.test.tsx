import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfirmDialog } from './ConfirmDialog';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';

import type { ComponentProps } from 'react';

type TestDialogProps = ComponentProps<typeof ConfirmDialog>;
type TestDialogOptions = Pick<
  TestDialogProps,
  'children' | 'error' | 'pending'
> &
  (
    | { tone: 'positive' | 'negative' }
    | Pick<
        Extract<TestDialogProps, { tone: 'critical' }>,
        'tone' | 'confirmText' | 'warning'
      >
  );

const title = 'フィードバックを削除しますか？';
const description = 'フィードバック「検索条件を保存したい」を削除します。';
const confirmLabel = '削除する';
const confirmText = '削除する';
const confirmationLabel = `確認のため「${confirmText}」と入力してください`;
const warning = '関連する投票・コメントもすべて削除されます。';

const TestDialog = (props: TestDialogProps) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        確認を開く
      </button>
      <ConfirmDialog
        {...props}
        open={open}
        onOpenChange={(details) => {
          setOpen(details.open);
          props.onOpenChange(details);
        }}
      />
    </>
  );
};

const openDialog = async (
  options: TestDialogOptions = { tone: 'negative' },
) => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  const onExitComplete = vi.fn();
  render(
    <TestDialog
      open={false}
      onOpenChange={onOpenChange}
      onExitComplete={onExitComplete}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      onConfirm={onConfirm}
      {...options}
    />,
  );
  const opener = screen.getByRole('button', { name: '確認を開く' });
  await user.click(opener);
  const dialog = await screen.findByRole('alertdialog', { name: title });
  return { user, dialog, opener, onConfirm, onOpenChange, onExitComplete };
};

const criticalOptions = { tone: 'critical', confirmText, warning } as const;

describe('ConfirmDialog', () => {
  beforeEach(mockVisibleClientRects);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('見出しと説明を読み上げ、閉じるボタンを表示しない', async () => {
    const { dialog } = await openDialog();

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(description);
    expect(
      within(dialog).queryByRole('button', { name: '閉じる' }),
    ).not.toBeInTheDocument();
  });

  it.each([
    'positive',
    'negative',
  ] as const)('%s はキャンセルにフォーカスし、確定できる', async (tone) => {
    const { user, dialog, onConfirm } = await openDialog({ tone });
    const cancel = within(dialog).getByRole('button', { name: 'キャンセル' });

    await waitFor(() => expect(cancel).toHaveFocus());
    await user.click(
      within(dialog).getByRole('button', { name: confirmLabel }),
    );

    expect(onConfirm).toHaveBeenCalledExactlyOnceWith();
  });

  it('幕を押しても開いたままで、Escape で閉じる', async () => {
    const { user, dialog, onOpenChange } = await openDialog();
    const cancel = within(dialog).getByRole('button', { name: 'キャンセル' });
    await waitFor(() => expect(cancel).toHaveFocus());

    const backdrop = document.querySelector(
      '[data-scope="dialog"][data-part="backdrop"]',
    );
    if (isNil(backdrop)) throw new Error('ダイアログの幕が見つかりません');
    // Ark が次のタスクで外側の操作を監視するのを待つ。
    await new Promise((resolve) => setTimeout(resolve, 50));
    await user.pointer({ keys: '[MouseLeft]', target: backdrop });
    // 外側を押したときに閉じる処理が動かないことを判定できるよう、次のフレームを待つ。
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(dialog).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();

    await user.keyboard('{Escape}');

    expect(onOpenChange).toHaveBeenCalledWith({ open: false });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('critical は警告を表示し、理由欄があっても確認欄にフォーカスする', async () => {
    const { dialog } = await openDialog({
      ...criticalOptions,
      children: <textarea aria-label="取り消し理由（任意）" />,
    });
    const content = within(dialog);
    const reason = content.getByRole('textbox', {
      name: '取り消し理由（任意）',
    });
    const confirmation = content.getByRole('textbox', {
      name: confirmationLabel,
    });

    expect(content.getByText('この操作は取り消せません。')).toBeVisible();
    expect(content.getByText(warning)).toBeVisible();
    expect(dialog).toHaveAccessibleDescription(description);
    expect(confirmation).toHaveAccessibleDescription(
      `この操作は取り消せません。 ${warning}`,
    );
    expect(content.getAllByRole('textbox')).toEqual([reason, confirmation]);
    expect(confirmation).toHaveAttribute('placeholder', confirmText);
    await waitFor(() => expect(confirmation).toHaveFocus());
  });

  it('確認文が一致するまでクリックと Enter で確定できない', async () => {
    const { user, dialog, onConfirm } = await openDialog(criticalOptions);
    const confirm = within(dialog).getByRole('button', { name: confirmLabel });
    const confirmation = within(dialog).getByRole('textbox', {
      name: confirmationLabel,
    });

    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(confirm).toHaveAccessibleDescription(confirmationLabel);
    await user.click(confirm);
    await user.type(confirmation, '削除{Enter}');
    await user.click(confirm);

    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it.each([
    'クリック',
    'Enter',
  ])('前後の空白を除いて一致すると %s で確定できる', async (method) => {
    const { user, dialog, onConfirm } = await openDialog(criticalOptions);
    const confirm = within(dialog).getByRole('button', { name: confirmLabel });
    const confirmation = within(dialog).getByRole('textbox', {
      name: confirmationLabel,
    });

    await user.type(confirmation, `  ${confirmText}  `);
    expect(confirm).not.toHaveAttribute('aria-disabled');

    if (method === 'Enter') {
      await user.keyboard('{Enter}');
    } else {
      await user.click(confirm);
    }

    await waitFor(() => expect(onConfirm).toHaveBeenCalledExactlyOnceWith());
  });

  it('送信中は確定とキャンセルを無効にし、Escape でも閉じない', async () => {
    const { user, dialog, onOpenChange, onConfirm } = await openDialog({
      tone: 'negative',
      pending: true,
    });
    const cancel = within(dialog).getByRole('button', { name: 'キャンセル' });
    const confirm = within(dialog).getByRole('button', { name: /削除する/ });

    await waitFor(() => expect(dialog).toHaveFocus());
    expect(cancel).toBeDisabled();
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await user.click(cancel);
    await user.click(confirm);
    await user.keyboard('{Escape}');

    expect(dialog).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('閉じて開き直すと確認欄が空に戻る', async () => {
    const { user, dialog, opener, onExitComplete } =
      await openDialog(criticalOptions);
    await user.type(
      within(dialog).getByRole('textbox', { name: confirmationLabel }),
      confirmText,
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'キャンセル' }),
    );
    await waitFor(() => {
      expect(onExitComplete).toHaveBeenCalledTimes(1);
      expect(dialog).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    });

    await user.click(opener);

    expect(
      await screen.findByRole('textbox', { name: confirmationLabel }),
    ).toHaveValue('');
    expect(screen.getByRole('button', { name: confirmLabel })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('失敗の帯をボタンのすぐ上に表示する', async () => {
    const error = '削除できませんでした。もう一度お試しください。';
    const { dialog } = await openDialog({ tone: 'negative', error });
    const alert = within(dialog).getByRole('alert');

    expect(alert).toHaveTextContent(error);
    expect(alert.nextElementSibling).toContainElement(
      within(dialog).getByRole('button', { name: confirmLabel }),
    );
  });
});
