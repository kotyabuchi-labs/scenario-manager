import { fireEvent, render, screen } from '@testing-library/react';
import { createStore, Provider } from 'jotai';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SessionShell } from './SessionShell';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { listReturnPositionAtom } from '@/components/blocks/TwoPaneLayout/useListReturnPosition';

const SESSION_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const createLink = (
  <a href="/sessions/new" onClick={(event) => event.preventDefault()}>
    セッションを作成
  </a>
);

vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
}));

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('SessionShell', () => {
  it.each([
    '/sessions',
    '/sessions/history',
    '/recruitments',
  ] as const)('%s の一覧を開き、ID が不正な場合も詳細ペインに表示する', (basePath) => {
    window.history.replaceState(null, '', basePath);
    const view = () => (
      <SessionShell basePath={basePath} list={<p>検索結果</p>}>
        <h1>ページが見つかりません</h1>
      </SessionShell>
    );
    const { rerender } = render(view(), { wrapper: Provider });

    expect(
      screen.getByRole('region', { name: 'セッション一覧' }),
    ).toHaveTextContent('検索結果');
    expect(
      screen.queryByRole('region', { name: 'セッション詳細' }),
    ).not.toBeInTheDocument();

    window.history.replaceState(null, '', `${basePath}/invalid-id`);
    rerender(view());

    expect(
      screen.getByRole('region', { name: 'セッション詳細' }),
    ).toHaveTextContent('ページが見つかりません');
  });

  it('募集カードの最新の検索条件と一覧 viewport の位置を保存する', () => {
    const store = createStore();
    const detailPath = `/recruitments/${SESSION_ID}`;
    window.history.replaceState(null, '', '/recruitments?q=before');
    render(
      <Provider store={store}>
        <SessionShell
          basePath="/recruitments"
          list={
            <BrowsePanel layout="list">
              <a
                href={`${detailPath}?q=harbor`}
                onClick={(event) => event.preventDefault()}
              >
                港町の募集
              </a>
            </BrowsePanel>
          }
        />
      </Provider>,
    );
    const card = screen.getByRole('link', { name: '港町の募集' });
    const viewport = card.closest<HTMLElement>('[data-can-scroll-down]');
    if (!viewport) throw new Error('一覧の viewport がありません');
    viewport.style.overflowY = 'auto';
    viewport.scrollTop = 240;

    fireEvent.click(card);

    expect(store.get(listReturnPositionAtom)).toEqual({
      listUrl: '/recruitments?q=harbor',
      targetPath: detailPath,
      scrollTop: 240,
    });
  });

  it('セッション一覧から作成へ進むとき、一覧の検索条件とページ位置を保存する', () => {
    const store = createStore();
    const listUrl = '/sessions?upcomingSort=created_desc';
    window.history.replaceState(null, '', listUrl);
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(120);
    render(
      <Provider store={store}>
        <SessionShell basePath="/sessions" list={createLink} />
      </Provider>,
    );

    fireEvent.click(screen.getByRole('link', { name: 'セッションを作成' }));

    expect(store.get(listReturnPositionAtom)).toEqual({
      listUrl,
      targetPath: '/sessions/new',
      scrollTop: 120,
    });
  });

  it('詳細を開いているときの作成リンクは一覧の復帰先を上書きしない', () => {
    const store = createStore();
    const detailPath = `/sessions/${SESSION_ID}`;
    const savedPosition = {
      listUrl: '/sessions',
      targetPath: detailPath,
      scrollTop: 120,
    };
    store.set(listReturnPositionAtom, savedPosition);
    window.history.replaceState(null, '', detailPath);
    render(
      <Provider store={store}>
        <SessionShell basePath="/sessions" list={createLink} />
      </Provider>,
    );

    fireEvent.click(screen.getByText('セッションを作成'));

    expect(store.get(listReturnPositionAtom)).toEqual(savedPosition);
  });
});
