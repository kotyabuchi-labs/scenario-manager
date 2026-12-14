// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useTwoPaneWidth } from '../useTwoPaneWidth';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useTwoPaneWidth', () => {
  it('測定できる要素がなければ null を返す', () => {
    const { result } = renderHook(() =>
      useTwoPaneWidth({ current: null }, 1072),
    );

    expect(result.current).toBeNull();
  });

  it('初回の幅を同期的に測定し、以降は ResizeObserver で判定する', () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    const callbacks: ((entries: ResizeObserverEntry[]) => void)[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: (entries: ResizeObserverEntry[]) => void) {
          callbacks.push(callback);
        }

        observe = observe;
        disconnect = disconnect;
      },
    );
    const shell = document.createElement('div');
    vi.spyOn(shell, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 1072, 100),
    );
    const shellRef = { current: shell };
    const resize = (width: number) => {
      act(() => {
        callbacks[0]?.([
          {
            target: shell,
            contentRect: new DOMRect(0, 0, width, 100),
            borderBoxSize: [],
            contentBoxSize: [],
            devicePixelContentBoxSize: [],
          },
        ]);
      });
    };

    const { result, unmount } = renderHook(() =>
      useTwoPaneWidth(shellRef, 1072),
    );

    expect(observe).toHaveBeenCalledWith(shell);
    expect(result.current).toBe(true);
    resize(1071.9);
    expect(result.current).toBe(false);
    resize(1072);
    expect(result.current).toBe(true);
    resize(1071);
    expect(result.current).toBe(false);
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
