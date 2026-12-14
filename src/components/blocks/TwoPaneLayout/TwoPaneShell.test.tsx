import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'jotai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as styles from './styles';
import { TwoPaneShell } from './TwoPaneShell';

import type { TwoPaneShellProps } from './TwoPaneShell';

const LIST_PATH = '/entries';
const DETAIL_PATH = '/entries/example';
const navigation = vi.hoisted(() => ({ pathname: '' }));

vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));

const shellProps = {
  listLabel: '投稿一覧',
  detailLabel: '投稿詳細',
  list: (
    <>
      <a
        href={`${DETAIL_PATH}?sort=new`}
        data-list-return-source="featured"
        onClick={(event) => event.preventDefault()}
      >
        注目の投稿
      </a>
      <a
        href={`${DETAIL_PATH}?sort=new`}
        onClick={(event) => event.preventDefault()}
      >
        検索結果
      </a>
    </>
  ),
  listReturnPosition: {
    isDetailHref: (pathname) => pathname === DETAIL_PATH,
    getScroller: (listPane) => listPane ?? window,
    getListUrl: (link) => `${LIST_PATH}${link.search}`,
  },
} satisfies Omit<TwoPaneShellProps, 'isDetailRoute'>;

const detail = <h1>投稿のタイトル</h1>;

describe('TwoPaneShell', () => {
  beforeEach(() => {
    navigation.pathname = LIST_PATH;
    window.history.replaceState(null, '', LIST_PATH);
  });

  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState(null, '', '/');
  });

  it('一覧ルートでは一覧の余白を使い、詳細を隠す', () => {
    render(
      <TwoPaneShell {...shellProps} isDetailRoute={false}>
        {detail}
      </TwoPaneShell>,
      { wrapper: Provider },
    );

    const listPane = screen.getByRole('region', { name: '投稿一覧' });
    expect(listPane).toHaveClass(styles.singleListPane);
    expect(listPane.parentElement).toHaveAttribute('data-pane-open', 'false');
    expect(
      screen.queryByRole('region', { name: '投稿詳細' }),
    ).not.toBeInTheDocument();
  });

  it('詳細を直接開くと共通の ScrollArea を表示する', () => {
    navigation.pathname = DETAIL_PATH;
    render(
      <TwoPaneShell {...shellProps} isDetailRoute>
        {detail}
      </TwoPaneShell>,
      { wrapper: Provider },
    );

    const viewport = screen
      .getByRole('heading', { name: '投稿のタイトル' })
      .closest('[data-can-scroll-down]');
    expect(viewport).toHaveClass(styles.detailScrollViewport);
    expect(viewport?.parentElement).toHaveClass(styles.detailScrollArea);
  });

  it.each([
    '検索結果',
    '注目の投稿',
  ])('詳細から一覧に戻ると %s にフォーカスを戻す', (name) => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
    });
    const { rerender } = render(
      <TwoPaneShell {...shellProps} isDetailRoute={false} />,
      { wrapper: Provider },
    );
    const listPane = screen.getByRole('region', { name: '投稿一覧' });
    const listLink = screen.getByRole('link', { name });
    listPane.scrollTop = 120;
    fireEvent.click(listLink);

    navigation.pathname = DETAIL_PATH;
    window.history.replaceState(null, '', DETAIL_PATH);
    rerender(
      <TwoPaneShell {...shellProps} isDetailRoute>
        {detail}
      </TwoPaneShell>,
    );

    expect(screen.getByRole('region', { name: '投稿一覧' })).toBe(listPane);
    expect(listPane).toHaveClass(styles.listPaneWithDetail);
    expect(listPane.parentElement).toHaveAttribute('data-pane-open', 'true');
    expect(screen.getByRole('region', { name: '投稿詳細' })).toBeVisible();

    listPane.scrollTop = 0;
    navigation.pathname = LIST_PATH;
    window.history.replaceState(null, '', `${LIST_PATH}?sort=new`);
    rerender(<TwoPaneShell {...shellProps} isDetailRoute={false} />);
    act(() => vi.advanceTimersToNextFrame());

    expect(listPane.scrollTop).toBe(120);
    expect(listLink).toHaveFocus();
  });
});
