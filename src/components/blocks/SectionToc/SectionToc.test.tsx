import { createRef, useEffect } from 'react';
import { composeStories } from '@storybook/react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import { isNil } from 'ramda';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useTwoPaneDetailScroller } from '../TwoPaneLayout';
import { TwoPaneDetailPane } from '../TwoPaneLayout/TwoPaneDetailPane';
import { TwoPaneStateContext } from '../TwoPaneLayout/TwoPaneStateContext';
import { SectionToc } from './SectionToc';
import * as stories from './SectionToc.stories';

import type { ReactNode } from 'react';

const { Controlled } = composeStories(stories);
const originalResizeObserver = globalThis.ResizeObserver;

const DetailPane = ({ children }: { children: ReactNode }) => (
  <TwoPaneStateContext
    value={{ isDetailOpen: true, isListVisible: true, openedInApp: false }}
  >
    <TwoPaneDetailPane label="詳細">{children}</TwoPaneDetailPane>
  </TwoPaneStateContext>
);

const mockIntersections = () => {
  const observer = vi.fn(function IntersectionObserver(
    _callback: (
      entries: Pick<IntersectionObserverEntry, 'target' | 'isIntersecting'>[],
    ) => void,
    { root }: IntersectionObserverInit,
  ) {
    return { root, observe: vi.fn(), disconnect: vi.fn() };
  });
  vi.stubGlobal('IntersectionObserver', observer);
  return observer;
};

const getViewport = (element: HTMLElement) => {
  const viewport = element.closest('[data-can-scroll-down]');
  if (!(viewport instanceof HTMLElement)) {
    throw new Error('詳細の viewport がありません');
  }
  return viewport;
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.useRealTimers();
});

describe('useTwoPaneDetailScroller', () => {
  it('詳細を包む ScrollArea の viewport を参照できる', () => {
    const { result } = renderHook(useTwoPaneDetailScroller, {
      wrapper: ({ children }) => (
        <DetailPane>
          {children}
          <p>詳細の内容</p>
        </DetailPane>
      ),
    });

    expect(result.current?.current).toBe(
      getViewport(screen.getByText('詳細の内容')),
    );
  });

  it('詳細ペインの外では null を返す', () => {
    const { result } = renderHook(useTwoPaneDetailScroller);
    expect(result.current).toBeNull();
  });
});

describe('SectionToc', () => {
  it('nav(目次) とリンクが描画される', () => {
    render(<Controlled />);
    const nav = screen.getByRole('navigation', { name: '目次' });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '概要' })).toHaveAttribute(
      'href',
      '#overview',
    );
  });

  it('activeId のリンクに aria-current=location が付く', () => {
    render(<Controlled />);
    // Controlled の activeId は 'sessions'（関連セッション）
    expect(
      screen.getByRole('link', { name: '関連セッション' }),
    ).toHaveAttribute('aria-current', 'location');
    expect(screen.getByRole('link', { name: '概要' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('rows の現在地に aria-current=location が付き、見出しを参照できる', () => {
    render(
      <>
        <h2 id="detail-toc-title">シナリオの目次</h2>
        <SectionToc
          appearance="rows"
          ariaLabelledBy="detail-toc-title"
          sections={[
            { id: 'overview', label: '概要' },
            { id: 'sessions', label: '関連セッション' },
          ]}
        />
      </>,
    );
    expect(
      screen.getByRole('navigation', { name: 'シナリオの目次' }),
    ).toHaveAttribute('aria-labelledby', 'detail-toc-title');
    expect(screen.getByRole('link', { name: '概要' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    expect(
      screen.getByRole('link', { name: '関連セッション' }),
    ).not.toHaveAttribute('aria-current');
  });

  it('tablist/tab role は使わない（タブに見せない）', () => {
    render(<Controlled />);
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('詳細の viewport と window を切り替え、現在地もスクロール先に追従する', () => {
    vi.useFakeTimers();
    // 他の要素の大きさを変えないよう、詳細の viewport だけに高さを与える。
    let viewportHeight = 400;
    const ViewportHeight = () => {
      const scroller = useTwoPaneDetailScroller();
      useEffect(() => {
        const viewport = scroller?.current;
        if (isNil(viewport)) throw new Error('詳細の viewport がありません');
        Object.defineProperty(viewport, 'clientHeight', {
          get: () => viewportHeight,
        });
      }, [scroller]);
      return null;
    };
    const intersections = mockIntersections();
    const resizes = vi.fn(function ResizeObserver(_callback: () => void) {
      return { observe: vi.fn(), disconnect: vi.fn() };
    });
    vi.stubGlobal('ResizeObserver', resizes);
    const computedStyle = document.createElement('div').style;
    computedStyle.overflowY = 'auto';
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(computedStyle);
    render(
      <DetailPane>
        <ViewportHeight />
        <SectionToc
          sections={[
            { id: 'first', label: '先頭' },
            { id: 'second', label: '次の区画' },
          ]}
        />
        <section id="first">先頭の内容</section>
        <section id="second">次の区画の内容</section>
      </DetailPane>,
    );
    const target = screen.getByText('次の区画の内容');
    const link = screen.getByRole('link', { name: '次の区画' });
    const viewport = getViewport(target);
    const tocObserverIndex = resizes.mock.results.findIndex(
      ({ type, value }) =>
        type === 'return' && value.observe.mock.calls.length === 1,
    );
    const updateObserver = resizes.mock.calls[tocObserverIndex]?.[0];
    if (typeof updateObserver !== 'function') {
      throw new Error('目次の ResizeObserver がありません');
    }
    viewport.scrollTo = vi.fn();
    target.scrollIntoView = vi.fn();
    viewport.scrollTop = 40;
    computedStyle.scrollMarginTop = '20px';

    expect(intersections.mock.lastCall?.[1].root).toBe(viewport);
    expect(intersections.mock.lastCall?.[1].rootMargin).toBe(
      '0px 0px -280px 0px',
    );
    fireEvent.click(link);
    expect(viewport.scrollTo).toHaveBeenCalledWith({
      top: 20,
      behavior: 'smooth',
    });
    act(() => {
      intersections.mock.lastCall?.[0]([{ target, isIntersecting: true }]);
      vi.runOnlyPendingTimers();
    });
    expect(link).toHaveAttribute('aria-current', 'location');

    computedStyle.overflowY = 'visible';
    fireEvent.click(link);
    expect(target.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
    expect(viewport.scrollTo).toHaveBeenCalledTimes(1);
    updateObserver();
    const initialObserver = intersections.mock.results[0];
    expect(
      initialObserver?.type === 'return' && initialObserver.value.disconnect,
    ).toHaveBeenCalledOnce();
    expect(intersections.mock.lastCall?.[1].root).toBeNull();

    computedStyle.overflowY = 'scroll';
    updateObserver();
    expect(intersections.mock.lastCall?.[1].root).toBe(viewport);

    viewportHeight = 500;
    updateObserver();
    expect(intersections.mock.lastCall?.[1].root).toBe(viewport);
    expect(intersections.mock.lastCall?.[1].rootMargin).toBe(
      '0px 0px -350px 0px',
    );
  });

  it('上側の帯に複数の区画が入ったら、後ろの区画を現在地にする', () => {
    vi.useFakeTimers();
    const intersections = mockIntersections();
    render(
      <>
        <SectionToc
          sections={[
            { id: 'about', label: '概要' },
            { id: 'members', label: '参加者' },
          ]}
        />
        <section id="about">概要の内容</section>
        <section id="members">参加者の内容</section>
      </>,
    );

    act(() => {
      intersections.mock.lastCall?.[0]([
        { target: screen.getByText('概要の内容'), isIntersecting: true },
        { target: screen.getByText('参加者の内容'), isIntersecting: true },
      ]);
      vi.runOnlyPendingTimers();
    });
    expect(screen.getByRole('link', { name: '参加者' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    expect(screen.getByRole('link', { name: '概要' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('押したリンクは、後ろの区画が帯に入っても自分でスクロールするまで現在地に残る', () => {
    vi.useFakeTimers();
    const intersections = mockIntersections();
    render(
      <>
        <SectionToc
          sections={[
            { id: 'about', label: '概要' },
            { id: 'members', label: '参加者' },
          ]}
        />
        <section id="about">概要の内容</section>
        <section id="members">参加者の内容</section>
      </>,
    );
    const about = screen.getByRole('link', { name: '概要' });
    const members = screen.getByRole('link', { name: '参加者' });
    screen.getByText('概要の内容').scrollIntoView = vi.fn();
    const reportBothVisible = () =>
      act(() => {
        intersections.mock.lastCall?.[0]([
          { target: screen.getByText('概要の内容'), isIntersecting: true },
          { target: screen.getByText('参加者の内容'), isIntersecting: true },
        ]);
        vi.runOnlyPendingTimers();
      });

    reportBothVisible();
    expect(members).toHaveAttribute('aria-current', 'location');

    // 短い区画へ移ると、すぐ下の区画も上側の帯に入る。
    fireEvent.click(about);
    reportBothVisible();
    expect(about).toHaveAttribute('aria-current', 'location');
    expect(members).not.toHaveAttribute('aria-current');

    // 自分でスクロールしたら、また帯の判定に従う。
    fireEvent.wheel(window);
    reportBothVisible();
    expect(members).toHaveAttribute('aria-current', 'location');
  });

  it('指定のスクロール領域の末尾では、最後の区画が上側に届かなくても現在地になる', () => {
    vi.useFakeTimers();
    const intersections = mockIntersections();
    const viewportRef = createRef<HTMLDivElement>();
    const computedStyle = document.createElement('div').style;
    computedStyle.overflowY = 'auto';
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(computedStyle);

    render(
      <>
        <SectionToc
          scrollViewportRef={viewportRef}
          sections={[
            { id: 'basic', label: '基本情報' },
            { id: 'settings', label: '設定' },
          ]}
        />
        <div ref={viewportRef}>
          <section id="basic">基本情報の内容</section>
          <section id="settings">設定の内容</section>
        </div>
      </>,
    );
    const viewport = viewportRef.current;
    if (isNil(viewport)) throw new Error('スクロール領域がありません');
    expect(intersections.mock.lastCall?.[1].root).toBe(viewport);
    Object.defineProperties(viewport, {
      scrollHeight: { value: 1000 },
      clientHeight: { value: 800 },
    });
    viewport.scrollTop = 200;
    fireEvent.scroll(viewport);
    act(() => vi.runOnlyPendingTimers());

    expect(screen.getByRole('link', { name: '設定' })).toHaveAttribute(
      'aria-current',
      'location',
    );
  });

  it('指定のスクロール領域の先頭では、後ろの区画が上側に入っていても最初の区画が現在地になる', () => {
    vi.useFakeTimers();
    const intersections = mockIntersections();
    const viewportRef = createRef<HTMLDivElement>();
    const computedStyle = document.createElement('div').style;
    computedStyle.overflowY = 'auto';
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(computedStyle);

    render(
      <>
        <SectionToc
          scrollViewportRef={viewportRef}
          sections={[
            { id: 'basic', label: '基本情報' },
            { id: 'settings', label: '設定' },
            { id: 'members', label: '参加者' },
          ]}
        />
        <div ref={viewportRef}>
          <section id="basic">基本情報の内容</section>
          <section id="settings">設定の内容</section>
          <section id="members">参加者の内容</section>
        </div>
      </>,
    );
    const viewport = viewportRef.current;
    if (isNil(viewport)) throw new Error('スクロール領域がありません');
    Object.defineProperties(viewport, {
      scrollHeight: { value: 1000 },
      clientHeight: { value: 800 },
    });
    const notify = intersections.mock.lastCall?.[0];
    const settle = () => act(() => vi.runOnlyPendingTimers());
    const currentLink = () =>
      screen
        .getAllByRole('link')
        .find((link) => link.getAttribute('aria-current') === 'location');

    notify?.([
      { target: screen.getByText('基本情報の内容'), isIntersecting: true },
      { target: screen.getByText('設定の内容'), isIntersecting: true },
    ]);
    settle();
    expect(currentLink()).toHaveTextContent('基本情報');

    viewport.scrollTop = 100;
    fireEvent.scroll(viewport);
    settle();
    expect(currentLink()).toHaveTextContent('設定');

    viewport.scrollTop = 0;
    fireEvent.scroll(viewport);
    settle();
    expect(currentLink()).toHaveTextContent('基本情報');
  });

  it('ペインの外では window で現在地を監視し、対象へスクロールする', () => {
    const intersections = mockIntersections();
    render(
      <>
        <SectionToc sections={[{ id: 'target', label: '対象' }]} />
        <section id="target" tabIndex={-1}>
          内容
        </section>
      </>,
    );
    const target = screen.getByText('内容');
    target.scrollIntoView = vi.fn();

    expect(intersections.mock.lastCall?.[1].root).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: '対象' }));
    expect(target).toHaveFocus();
    expect(target.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
  });

  it('セクションが空なら何も描画しない', () => {
    render(<SectionToc sections={[]} />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
