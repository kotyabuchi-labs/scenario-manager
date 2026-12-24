import { createRef } from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ElementPicker } from './ElementPicker';

import type { DescribedElement } from './describeElement';

const onPick = vi.fn<(picked: DescribedElement) => void>();
const onCancel = vi.fn();
const onPageClick = vi.fn();

const cancelButtonRef = createRef<HTMLButtonElement>();

const picker = (
  <ElementPicker
    key="picker"
    onPick={onPick}
    onCancel={onCancel}
    cancelButtonRef={cancelButtonRef}
  />
);

const renderPicker = () =>
  render(
    <>
      <button type="button" onClick={onPageClick}>
        参加を申し込む
      </button>
      {picker}
    </>,
  );

const getTarget = () => screen.getByRole('button', { name: '参加を申し込む' });

const touch = { pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 10 };

beforeEach(() => {
  vi.resetAllMocks();
  // jsdom には elementFromPoint が無い
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => getTarget(),
  });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, 'elementFromPoint');
});

describe('ElementPicker', () => {
  it('指で押して離すと、枠が付いて「この要素を選ぶ」が出る', () => {
    renderPicker();
    fireEvent.pointerDown(getTarget(), touch);
    fireEvent.pointerUp(getTarget(), touch);
    // pointerdown を止めたときの click は detail が 0 になる
    fireEvent.click(getTarget(), { detail: 0 });

    expect(screen.getByTestId('element-highlight')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'この要素を選ぶ' }),
    ).toBeInTheDocument();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('枠を付けたあとに要素がずれたら（スクロールや画像の読み込みなど）、枠が付いていき、選んだときの位置を渡す', async () => {
    renderPicker();
    fireEvent.pointerDown(getTarget(), touch);
    fireEvent.pointerUp(getTarget(), touch);
    vi.spyOn(getTarget(), 'getBoundingClientRect').mockReturnValue(
      new DOMRect(8, 120, 160, 44),
    );
    await waitFor(() =>
      expect(screen.getByTestId('element-highlight')).toHaveStyle({
        '--element-y': '120px',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'この要素を選ぶ' }));

    expect(onPick.mock.calls[0]?.[0].description).toMatchObject({
      positionX: 8,
      positionY: 120,
      width: 160,
      height: 44,
    });
  });

  it('指の動きがスクロールになったときは、タップにしない', () => {
    renderPicker();
    fireEvent.pointerDown(getTarget(), touch);
    fireEvent.pointerCancel(getTarget(), touch);
    fireEvent.pointerUp(getTarget(), touch);

    expect(screen.queryByTestId('element-highlight')).toBeNull();
  });

  it('指が大きく動いたときは、タップにしない', () => {
    renderPicker();
    fireEvent.pointerDown(getTarget(), touch);
    fireEvent.pointerUp(getTarget(), { ...touch, clientY: 40 });

    expect(screen.queryByTestId('element-highlight')).toBeNull();
  });

  it('読み上げソフトなどから位置の無い click が届くと、その要素を選ぶ', () => {
    renderPicker();
    fireEvent.click(getTarget(), { detail: 0 });

    expect(onPick).toHaveBeenCalledExactlyOnceWith({
      element: getTarget(),
      description: expect.objectContaining({ label: '参加を申し込む' }),
    });
    expect(onPageClick).not.toHaveBeenCalled();
  });

  it('案内の「キャンセル」の上の Enter では、要素を選ばずにやめる', async () => {
    const user = userEvent.setup();
    renderPicker();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'キャンセル' })).toHaveFocus(),
    );
    await user.keyboard('{Enter}');

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('枠を付けた要素が画面から消えていたら、選ばずに選び方の案内へ戻す', () => {
    const { rerender } = renderPicker();
    fireEvent.pointerDown(getTarget(), touch);
    fireEvent.pointerUp(getTarget(), touch);
    rerender(
      <>
        {null}
        {picker}
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'この要素を選ぶ' }));

    expect(onPick).not.toHaveBeenCalled();
    expect(screen.queryByTestId('element-highlight')).toBeNull();
    expect(screen.queryByRole('button', { name: 'この要素を選ぶ' })).toBeNull();
  });

  it('枠を付けた要素が画面から消えたら、枠も消す', async () => {
    const { rerender } = renderPicker();
    fireEvent.pointerDown(getTarget(), touch);
    fireEvent.pointerUp(getTarget(), touch);
    rerender(
      <>
        {null}
        {picker}
      </>,
    );

    await waitFor(() =>
      expect(screen.queryByTestId('element-highlight')).toBeNull(),
    );
  });

  it('Esc は、離したときにやめる（押し続けた Esc を、戻ったダイアログに届けない）', () => {
    renderPicker();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.keyDown(document.body, { key: 'Escape', repeat: true });
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.keyUp(document.body, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('Enter は、画面の要素の上で押して離したときに選ぶ', () => {
    renderPicker();
    getTarget().focus();
    // 始めるときに押した Enter を、選択中に離しただけでは選ばない
    fireEvent.keyUp(getTarget(), { key: 'Enter' });
    expect(onPick).not.toHaveBeenCalled();

    fireEvent.keyDown(getTarget(), { key: 'Enter' });
    expect(onPick).not.toHaveBeenCalled();
    fireEvent.keyUp(getTarget(), { key: 'Enter' });
    expect(onPick).toHaveBeenCalledOnce();
  });

  it('始めるときの Enter を押し続けても、案内の「キャンセル」を押したことにしない', async () => {
    renderPicker();
    const cancel = await screen.findByRole('button', { name: 'キャンセル' });

    // 止めなければ true が返る
    expect(fireEvent.keyDown(cancel, { key: 'Enter', repeat: true })).toBe(
      false,
    );
    expect(fireEvent.keyDown(cancel, { key: 'Enter' })).toBe(true);
  });

  it.each([
    'ArrowDown',
    'PageDown',
    'Home',
    'F5',
  ])('画面の要素に移ったあとも、%s はブラウザーの動きに任せる', (key) => {
    renderPicker();
    getTarget().focus();
    expect(fireEvent.keyDown(getTarget(), { key })).toBe(true);
  });

  it('入力欄に移ったときは、矢印キーで値を変えさせない', () => {
    renderPicker();
    const input = document.createElement('input');
    input.type = 'range';
    document.body.appendChild(input);
    input.focus();
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(false);
    input.remove();
  });

  it('途中で部品が外れたら、画面の操作を元に戻す', () => {
    const { rerender } = renderPicker();
    expect(document.documentElement).toHaveAttribute('data-element-picking');

    rerender(
      <button type="button" onClick={onPageClick}>
        参加を申し込む
      </button>,
    );
    expect(document.documentElement).not.toHaveAttribute(
      'data-element-picking',
    );
    expect(screen.queryByRole('region', { name: '要素の選択' })).toBeNull();
    fireEvent.click(getTarget());
    expect(onPageClick).toHaveBeenCalledOnce();
  });
});
