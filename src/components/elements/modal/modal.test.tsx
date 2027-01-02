import { createRef, useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Modal } from './modal';
import * as styles from './styles';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';

import type { ComponentProps } from 'react';

type TestModalProps = Partial<
  Omit<ComponentProps<typeof Modal>, 'open' | 'onOpenChange' | 'trigger'>
>;

const TestModal = ({
  children = <p>ダイアログの本文</p>,
  ...props
}: TestModalProps) => {
  const [open, setOpen] = useState(false);

  return (
    <Modal
      title="ダイアログの見出し"
      {...props}
      open={open}
      onOpenChange={(details) => setOpen(details.open)}
      trigger={<button type="button">開く</button>}
    >
      {children}
    </Modal>
  );
};

const openModal = async (props?: TestModalProps) => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  render(<TestModal {...props} />);
  const trigger = screen.getByRole('button', { name: '開く' });
  await user.click(trigger);
  return { user, trigger };
};

const pressBackdrop = async (user: ReturnType<typeof userEvent.setup>) => {
  const backdrop = document.querySelector(
    '[data-scope="dialog"][data-part="backdrop"]',
  );
  if (isNil(backdrop)) throw new Error('ダイアログの幕が見つかりません');
  // Ark は開いた直後の次のタスクで外側の操作の監視を始めるため、少し待つ。
  await new Promise((resolve) => setTimeout(resolve, 50));
  await user.pointer({ keys: '[MouseLeft]', target: backdrop });
};

describe('Modal', () => {
  beforeEach(mockVisibleClientRects);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    'dialog',
    'alertdialog',
  ] as const)('%s の role と aria-modal を付け、見出しを名前として使う', async (role) => {
    await openModal({ role });

    expect(
      screen.getByRole(role, { name: 'ダイアログの見出し' }),
    ).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('ダイアログの本文')).toBeVisible();
  });

  it('description を aria-describedby で関連付ける', async () => {
    const description = '削除すると元に戻せません。';
    await openModal({ description });

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute(
      'aria-describedby',
      screen.getByText(description).id,
    );
    expect(dialog).toHaveAccessibleDescription(description);
  });

  it('既定では幕を押しても閉じない', async () => {
    const { user } = await openModal();
    const close = screen.getByRole('button', { name: '閉じる' });
    await waitFor(() => expect(close).toHaveFocus());

    await pressBackdrop(user);
    // Ark は次のフレームで外側の操作を判定するため、閉じる処理が走る時間を待つ。
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(screen.getByRole('dialog')).toBeVisible();
  });

  it('closeOnInteractOutside が true なら幕を押すと閉じる', async () => {
    const { user } = await openModal({ closeOnInteractOutside: true });
    const close = screen.getByRole('button', { name: '閉じる' });
    await waitFor(() => expect(close).toHaveFocus());

    await pressBackdrop(user);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('既定では Escape で閉じる', async () => {
    const { user } = await openModal();
    const close = screen.getByRole('button', { name: '閉じる' });
    await waitFor(() => expect(close).toHaveFocus());

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closeOnEscape が false なら Escape で閉じない', async () => {
    const { user } = await openModal({ closeOnEscape: false });
    const close = screen.getByRole('button', { name: '閉じる' });
    await waitFor(() => expect(close).toHaveFocus());

    await user.keyboard('{Escape}');

    expect(screen.getByRole('dialog')).toBeVisible();
  });

  it.each([
    true,
    false,
  ])('dismissible が false なら閉じる操作が効かない（mobileSheet=%s）', async (mobileSheet) => {
    const { user } = await openModal({ mobileSheet, dismissible: false });
    const dialog = await screen.findByRole('dialog');

    expect(screen.getByRole('button', { name: '閉じる' })).toBeDisabled();
    expect(
      document.querySelector('[data-scope="drawer"][data-part="grabber"]'),
    ).toBeNull();

    await user.keyboard('{Escape}');

    expect(dialog).toBeVisible();
  });

  it('既定の field は最初の入力欄にフォーカスする', async () => {
    await openModal({
      children: (
        <>
          <input type="hidden" name="id" />
          <input type="radio" aria-label="種別" />
          <input type="checkbox" aria-label="公開する" />
          <input aria-label="変更できない項目" disabled />
          <input aria-label="名前" />
          <textarea aria-label="説明" />
        </>
      ),
    });

    const field = screen.getByRole('textbox', { name: '名前' });
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('close は入力欄があっても閉じるボタンにフォーカスする', async () => {
    await openModal({
      initialFocus: 'close',
      children: <input aria-label="名前" />,
    });

    const close = screen.getByRole('button', { name: '閉じる' });
    await waitFor(() => expect(close).toHaveFocus());
  });

  it('関数が返す要素にフォーカスする', async () => {
    const cancelRef = createRef<HTMLButtonElement>();
    await openModal({
      initialFocus: () => cancelRef.current,
      children: <input aria-label="名前" />,
      footer: (
        <button type="button" ref={cancelRef}>
          キャンセル
        </button>
      ),
    });

    const cancel = screen.getByRole('button', { name: 'キャンセル' });
    await waitFor(() => expect(cancel).toHaveFocus());
  });

  it('入力欄と閉じるボタンがなければ面にフォーカスする', async () => {
    await openModal({ showCloseButton: false });

    expect(screen.queryByRole('button', { name: '閉じる' })).toBeNull();
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveFocus());
  });

  it('閉じるボタンで閉じると開いたボタンへフォーカスが戻る', async () => {
    const { user, trigger } = await openModal();
    const close = screen.getByRole('button', { name: '閉じる' });
    await waitFor(() => expect(close).toHaveFocus());

    await user.click(close);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(trigger).toHaveFocus();
    });
  });

  it('失敗の帯を role="alert" でボタンのすぐ上に表示する', async () => {
    await openModal({
      alert: '送信できませんでした',
      footer: <button type="button">送信する</button>,
    });

    const alert = screen.getByRole('alert');
    const submit = screen.getByRole('button', { name: '送信する' });
    expect(alert).toHaveTextContent('送信できませんでした');
    expect(alert.nextElementSibling).toContainElement(submit);
  });

  it('titleAddon を、名前に含めずに見出しの隣へ表示する', async () => {
    await openModal({ titleAddon: <span>2件</span> });

    const title = screen.getByRole('heading', { name: 'ダイアログの見出し' });
    expect(title.nextElementSibling).toHaveTextContent('2件');
    expect(
      screen.getByRole('dialog', { name: 'ダイアログの見出し' }),
    ).toBeVisible();
  });

  it('bodyLabel を渡すと、本文が名前を持ち、キーボードで選んでスクロールできる', async () => {
    await openModal({ bodyLabel: '変わること' });

    const body = screen.getByRole('group', { name: '変わること' });
    expect(body).toHaveTextContent('ダイアログの本文');
    expect(body).toHaveAttribute('tabindex', '0');
  });

  it('pinned を、スクロールする本文の外で、失敗の帯の上に表示する', async () => {
    await openModal({
      bodyLabel: '変わること',
      pinned: <p>下に固定するもの</p>,
      alert: '送信できませんでした',
    });

    const pinned = screen.getByText('下に固定するもの');
    expect(screen.getByRole('group')).not.toContainElement(pinned);
    expect(
      pinned.compareDocumentPosition(screen.getByRole('alert')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('finalFocus を渡すと、閉じたあとにその要素へフォーカスを移す', async () => {
    const { user } = await openModal({
      finalFocus: () => screen.getByRole('button', { name: '戻り先' }),
      outside: <button type="button">戻り先</button>,
    });
    // 開いた直後はまだ Escape を受け取らないので、中にフォーカスが移るまで待つ
    const close = screen.getByRole('button', { name: '閉じる' });
    await waitFor(() => expect(close).toHaveFocus());
    await user.keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.getByRole('button', { name: '戻り先' })).toHaveFocus(),
    );
  });

  it('outside は、閉じている間も描く', () => {
    render(<TestModal outside={<p>ダイアログの外</p>} />);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('ダイアログの外')).toBeVisible();
  });

  it('Escapeキーでモーダルを閉じて開いたボタンへフォーカスを戻す', async () => {
    const { user, trigger } = await openModal();
    const close = screen.getByRole('button', { name: '閉じる' });
    await waitFor(() => expect(close).toHaveFocus());

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(trigger).toHaveFocus();
    });
  });

  it.each([
    [true, 'drawer', 1],
    [false, 'dialog', 0],
  ] as const)('mobileSheet=%s では %s で開き、つかんで下げるハンドルを %i 個出す', async (mobileSheet, scope, grabberCount) => {
    await openModal({ mobileSheet });

    expect(screen.getByRole('dialog')).toHaveAttribute('data-scope', scope);
    expect(
      document.querySelectorAll('[data-scope="drawer"][data-part="grabber"]'),
    ).toHaveLength(grabberCount);
  });

  it.each([
    [true, 'スマホのシートではフッターも本文と一緒にスクロールする'],
    [false, 'ダイアログでは本文だけがスクロールし、フッターは下に残る'],
  ] as const)('mobileSheet=%s: %s', async (mobileSheet, _description) => {
    await openModal({
      mobileSheet,
      footer: <button type="button">送信する</button>,
    });

    const body = screen.getByText('ダイアログの本文').parentElement;
    const footer = screen
      .getByRole('button', { name: '送信する' })
      .closest('footer');
    expect(body?.parentElement).toBe(footer?.parentElement);
    expect(footer?.parentElement).toHaveClass(
      ...styles.scrollArea({ mobileSheet }).split(' '),
    );
    expect(body).toHaveClass(...styles.body({ mobileSheet }).split(' '));
  });
});
