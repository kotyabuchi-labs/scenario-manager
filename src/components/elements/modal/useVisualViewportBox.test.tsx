import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useVisualViewportBox } from './useVisualViewportBox';

/** キーボードの開閉で位置と高さが変わる、見えている範囲の代わり。 */
class FakeVisualViewport extends EventTarget {
  offsetTop = 0;
  height = 800;

  change(next: { offsetTop: number; height: number }) {
    this.offsetTop = next.offsetTop;
    this.height = next.height;
    this.dispatchEvent(new Event('resize'));
  }
}

describe('useVisualViewportBox', () => {
  let viewport: FakeVisualViewport;
  const original = window.visualViewport;

  beforeEach(() => {
    viewport = new FakeVisualViewport();
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: viewport,
    });
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: original,
    });
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.innerHTML = '';
    sessionStorage.clear();
  });

  /** ダイアログの中に入力欄と押しボタンを置き、その中身を返す。 */
  const renderDialogWithField = () => {
    const content = document.createElement('div');
    const field = document.createElement('input');
    const button = document.createElement('button');
    content.appendChild(field);
    content.appendChild(button);
    document.body.appendChild(content);
    field.scrollIntoView = vi.fn();
    const contentRef = { current: content };
    const hook = renderHook(() => useVisualViewportBox(true, contentRef));
    return { ...hook, field, button };
  };

  /** 入力欄を押してキーボードが開き、別のボタンを押して閉じるまでを1回流す。 */
  const openAndCloseKeyboardOnce = (
    field: HTMLElement,
    button: HTMLElement,
  ) => {
    act(() => field.focus());
    act(() => viewport.change({ offsetTop: 0, height: 420 }));
    act(() => button.focus());
    act(() => viewport.change({ offsetTop: 0, height: 800 }));
  };

  /** 指で入力欄を押す（押した要素にフォーカスが移る）。 */
  const tap = (element: HTMLElement) => {
    act(() => {
      element.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      element.focus();
    });
  };

  it('一度開いたキーボードの高さを覚え、次に入力欄を押した瞬間からその高さへ縮める', () => {
    const { result, field, button } = renderDialogWithField();
    openAndCloseKeyboardOnce(field, button);

    tap(field);

    expect(result.current).toEqual({
      '--visual-viewport-top': '0px',
      '--visual-viewport-height': '420px',
    });
  });

  it('ダイアログを開いたときの自動のフォーカスでは、キーボードが出ないので縮めない', () => {
    const { result, field, button } = renderDialogWithField();
    openAndCloseKeyboardOnce(field, button);
    // ダイアログを開くボタンを押し終えてから、開いたダイアログが入力欄にフォーカスする
    act(() => {
      button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      button.click();
    });

    act(() => field.focus());

    expect(result.current).toEqual({
      '--visual-viewport-top': '0px',
      '--visual-viewport-height': '800px',
    });
  });

  it('キーボードの高さを知らないうちは、入力欄を押しても見えている範囲が変わるまで縮めない', () => {
    const { result, field } = renderDialogWithField();

    tap(field);

    expect(result.current).toEqual({
      '--visual-viewport-top': '0px',
      '--visual-viewport-height': '800px',
    });
  });

  it('入力欄から別のボタンへ移った瞬間に、キーボードが閉じる前の高さへ戻し始める', () => {
    const { result, field, button } = renderDialogWithField();
    act(() => field.focus());
    act(() => viewport.change({ offsetTop: 0, height: 420 }));

    act(() => button.focus());

    expect(result.current).toEqual({
      '--visual-viewport-top': '0px',
      '--visual-viewport-height': '800px',
    });
  });

  it('入力欄から別の入力欄へ移るときは、キーボードが開いたままなので縮めたままにする', () => {
    const { result, field, button } = renderDialogWithField();
    const next = document.createElement('input');
    button.parentElement?.insertBefore(next, button);
    act(() => field.focus());
    act(() => viewport.change({ offsetTop: 0, height: 420 }));

    act(() => next.focus());

    expect(result.current).toEqual({
      '--visual-viewport-top': '0px',
      '--visual-viewport-height': '420px',
    });
  });

  it('先に縮めたあと、キーボードが出きる前のスクロールでは元の大きさへ戻さない', () => {
    const { result, field, button } = renderDialogWithField();
    openAndCloseKeyboardOnce(field, button);
    tap(field);

    act(() => viewport.dispatchEvent(new Event('scroll')));

    expect(result.current).toEqual({
      '--visual-viewport-top': '0px',
      '--visual-viewport-height': '420px',
    });
  });

  it('先に縮めてもキーボードが出てこなければ、見えている範囲の大きさへ戻す', () => {
    const { result, field, button } = renderDialogWithField();
    openAndCloseKeyboardOnce(field, button);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    tap(field);
    act(() => vi.advanceTimersByTime(1000));

    expect(result.current).toEqual({
      '--visual-viewport-top': '0px',
      '--visual-viewport-height': '800px',
    });
  });

  it('見えている範囲の位置と高さを CSS 変数で返し、キーボードが開くと追従する', () => {
    const contentRef = { current: document.createElement('div') };
    const { result } = renderHook(() => useVisualViewportBox(true, contentRef));

    expect(result.current).toEqual({
      '--visual-viewport-top': '0px',
      '--visual-viewport-height': '800px',
    });

    act(() => viewport.change({ offsetTop: 120, height: 420 }));

    expect(result.current).toEqual({
      '--visual-viewport-top': '120px',
      '--visual-viewport-height': '420px',
    });
  });

  it('見えている範囲が変わったら、ダイアログの中でフォーカス中の欄を見える位置へ動かす', () => {
    const content = document.createElement('div');
    const field = document.createElement('input');
    content.appendChild(field);
    document.body.appendChild(content);
    field.focus();
    const scrollIntoView = vi.fn();
    field.scrollIntoView = scrollIntoView;

    const contentRef = { current: content };
    renderHook(() => useVisualViewportBox(true, contentRef));
    scrollIntoView.mockClear();
    act(() => viewport.change({ offsetTop: 0, height: 420 }));

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('外枠が縮み終わったら、フォーカス中の欄をもう一度見える位置へ動かす', () => {
    const positioner = document.createElement('div');
    const content = document.createElement('div');
    const field = document.createElement('input');
    content.appendChild(field);
    positioner.appendChild(content);
    document.body.appendChild(positioner);
    field.focus();
    const scrollIntoView = vi.fn();
    field.scrollIntoView = scrollIntoView;

    const contentRef = { current: content };
    renderHook(() => useVisualViewportBox(true, contentRef));
    scrollIntoView.mockClear();
    const end = new Event('transitionend', { bubbles: true });
    Object.defineProperty(end, 'propertyName', { value: 'height' });
    positioner.dispatchEvent(end);

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('ダイアログの外にフォーカスがあるときは動かさない', () => {
    const outside = document.createElement('input');
    document.body.appendChild(outside);
    outside.focus();
    const scrollIntoView = vi.fn();
    outside.scrollIntoView = scrollIntoView;

    const contentRef = { current: document.createElement('div') };
    renderHook(() => useVisualViewportBox(true, contentRef));
    act(() => viewport.change({ offsetTop: 0, height: 420 }));

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('閉じているときは何も返さない', () => {
    const contentRef = { current: null };
    const { result } = renderHook(() =>
      useVisualViewportBox(false, contentRef),
    );

    expect(result.current).toBeUndefined();
  });
});
