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
    document.body.innerHTML = '';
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
