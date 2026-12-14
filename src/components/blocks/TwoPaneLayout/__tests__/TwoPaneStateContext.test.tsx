// @vitest-environment jsdom

import { createRef, type PropsWithChildren } from 'react';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TwoPaneStateProvider, useTwoPaneState } from '../TwoPaneStateContext';

const navigation = vi.hoisted(() => ({ pathname: '/items/first' }));
const width = vi.hoisted((): { isWide: boolean | null } => ({ isWide: null }));

vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));
vi.mock('../useTwoPaneWidth', () => ({ useTwoPaneWidth: () => width.isWide }));

afterEach(cleanup);

const createWrapper = (isDetailRoute: boolean) => {
  const shellRef = createRef<HTMLElement>();
  return ({ children }: PropsWithChildren) => (
    <TwoPaneStateProvider isDetailRoute={isDetailRoute} shellRef={shellRef}>
      {children}
    </TwoPaneStateProvider>
  );
};

describe('TwoPaneStateProvider', () => {
  it('詳細の直開きでは openedInApp が false で、pathname が変わると true になる', () => {
    navigation.pathname = '/items/first';
    width.isWide = null;
    const { result, rerender } = renderHook(useTwoPaneState, {
      wrapper: createWrapper(true),
    });

    expect(result.current.openedInApp).toBe(false);
    navigation.pathname = '/items/second';
    rerender();
    expect(result.current.openedInApp).toBe(true);
  });

  it.each([
    { isDetailRoute: false, isWide: null, isListVisible: true },
    { isDetailRoute: true, isWide: null, isListVisible: false },
    { isDetailRoute: true, isWide: false, isListVisible: false },
    { isDetailRoute: true, isWide: true, isListVisible: true },
  ])('詳細ルート=$isDetailRoute・2ペイン幅=$isWide では一覧の表示が $isListVisible になる', ({
    isDetailRoute,
    isWide,
    isListVisible,
  }) => {
    navigation.pathname = isDetailRoute ? '/items/first' : '/items';
    width.isWide = isWide;
    const { result } = renderHook(useTwoPaneState, {
      wrapper: createWrapper(isDetailRoute),
    });

    expect(result.current.isDetailOpen).toBe(isDetailRoute);
    expect(result.current.isListVisible).toBe(isListVisible);
  });
});
