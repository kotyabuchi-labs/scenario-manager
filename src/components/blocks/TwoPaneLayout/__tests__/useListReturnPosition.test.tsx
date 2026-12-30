// @vitest-environment jsdom

import { type MouseEvent, useRef } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { createStore, Provider } from 'jotai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useListReturnPosition } from '../useListReturnPosition';

vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
}));

const LIST_URL = '/items?sort=newest';
const FIRST_DETAIL_PATH = '/items/first';
const SECOND_DETAIL_PATH = '/items/second';

const preventNavigation = (event: MouseEvent<HTMLAnchorElement>) => {
  event.preventDefault();
};

const List = ({ isListRoute }: { isListRoute: boolean }) => {
  const listRef = useRef<HTMLElement>(null);
  const handleClick = useListReturnPosition({
    listRef,
    isListRoute,
    isDetailHref: (path) =>
      path === FIRST_DETAIL_PATH || path === SECOND_DETAIL_PATH,
    getScroller: () => window,
  });
  return (
    <section
      aria-label="一覧"
      ref={listRef}
      onClickCapture={handleClick}
      tabIndex={-1}
    >
      <a href={FIRST_DETAIL_PATH} onClick={preventNavigation}>
        1件目
      </a>
      <a href={SECOND_DETAIL_PATH} onClick={preventNavigation}>
        2件目
      </a>
      <a
        href={FIRST_DETAIL_PATH}
        target="_blank"
        rel="noreferrer"
        onClick={preventNavigation}
      >
        別タブ
      </a>
      <a
        href={`https://example.org${FIRST_DETAIL_PATH}`}
        onClick={preventNavigation}
      >
        外部サイト
      </a>
    </section>
  );
};

const runFrame = () => {
  act(() => {
    vi.advanceTimersToNextFrame();
  });
};

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
  });
  window.history.replaceState({}, '', LIST_URL);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.history.replaceState({}, '', '/');
});

describe('useListReturnPosition', () => {
  it('一覧が再マウントされたときに、保存したスクロール位置とリンクに戻る', () => {
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(240);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const store = createStore();
    const view = (
      <Provider store={store}>
        <List isListRoute />
      </Provider>
    );
    const { unmount } = render(view);
    fireEvent.click(screen.getByRole('link', { name: '1件目' }));
    window.history.replaceState({}, '', FIRST_DETAIL_PATH);
    unmount();

    window.history.replaceState({}, '', LIST_URL);
    render(view);
    const firstLink = screen.getByRole('link', { name: '1件目' });
    vi.spyOn(firstLink, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, -10, 100, 20),
    );
    const scrollIntoView = vi.fn();
    Object.defineProperty(firstLink, 'scrollIntoView', {
      value: scrollIntoView,
    });
    runFrame();

    expect(scrollTo).toHaveBeenCalledWith({ top: 240, behavior: 'instant' });
    expect(document.activeElement).toBe(firstLink);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('詳細上のクリックではフォーカス先を更新し、戻ったときに画面外なら表示する', () => {
    const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(240);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const store = createStore();
    const view = (isListRoute: boolean) => (
      <Provider store={store}>
        <List isListRoute={isListRoute} />
      </Provider>
    );
    const { rerender } = render(view(true));
    fireEvent.click(screen.getByRole('link', { name: '1件目' }));
    window.history.replaceState({}, '', FIRST_DETAIL_PATH);
    rerender(view(false));
    scrollY.mockReturnValue(720);
    const secondLink = screen.getByRole('link', { name: '2件目' });
    fireEvent.click(secondLink);
    window.history.replaceState({}, '', SECOND_DETAIL_PATH);
    rerender(view(false));
    vi.spyOn(secondLink, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, window.innerHeight + 20, 100, 20),
    );
    const scrollIntoView = vi.fn();
    Object.defineProperty(secondLink, 'scrollIntoView', {
      value: scrollIntoView,
    });

    window.history.replaceState({}, '', LIST_URL);
    rerender(view(true));
    runFrame();

    expect(scrollTo).toHaveBeenCalledWith({ top: 240, behavior: 'instant' });
    expect(document.activeElement).toBe(secondLink);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it.each([
    { name: '1件目', modifiers: { ctrlKey: true }, condition: 'Ctrlキー付き' },
    { name: '1件目', modifiers: { metaKey: true }, condition: 'Metaキー付き' },
    {
      name: '1件目',
      modifiers: { shiftKey: true },
      condition: 'Shiftキー付き',
    },
    { name: '1件目', modifiers: { altKey: true }, condition: 'Altキー付き' },
    { name: '別タブ', modifiers: {}, condition: '別タブ' },
    { name: '外部サイト', modifiers: {}, condition: '別オリジン' },
  ])('$condition のクリックでは位置を保存しない', ({ name, modifiers }) => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const store = createStore();
    const view = (
      <Provider store={store}>
        <List isListRoute />
      </Provider>
    );
    const { unmount } = render(view);
    fireEvent.click(screen.getByRole('link', { name }), modifiers);
    unmount();

    render(view);
    runFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(screen.getByRole('link', { name }));
  });
});
