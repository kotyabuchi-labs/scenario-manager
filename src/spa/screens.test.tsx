import { Suspense, useState } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import {
  notFound,
  redirect,
  usePathname,
  useSearchParams,
} from 'next/navigation';
import { parseAsString, useQueryState } from 'nuqs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isMovedScreen } from './movedScreens';
import { createScreenRouter } from './router';
import { createLayoutPart, createPagePart } from './screens';

import { screenQuery } from '@/lib/api/screenQuery';
import { getQueryClient } from '@/lib/queryClient';

import type { Route } from 'next';
import type { PropsWithChildren } from 'react';
import type { ScreenInput } from '@/types/screenInput';
import type { ScreenFolder } from './screens';

// 画面のビルド（vite.config.ts）と同じ差し替え
vi.mock('next/link', () => import('./next/link'));
vi.mock('next/navigation', () => import('./next/navigation'));
vi.mock('./movedScreens');
vi.mock('@/app/_components/DevTools', () => ({ DevTools: () => null }));

const read = vi.fn<(name: string) => Promise<string>>();
const itemQuery = (id = '') => screenQuery(['item', id], () => read(id));

const Shell = ({ children }: PropsWithChildren) => {
  const [count, setCount] = useState(0);
  return (
    <>
      <button type="button" onClick={() => setCount(count + 1)}>
        描き直し {count}
      </button>
      <nav>
        <Link href={'/items' as Route}>一覧</Link>
        <Link href={'/items/a' as Route}>Aの詳細</Link>
        <Link href={'/items/b' as Route}>Bの詳細</Link>
        <Link href={'/plain/a' as Route}>待つA</Link>
        <Link href="?q=1.0&q=2">絞り込む</Link>
        <Link href={'/gone' as Route}>無い画面</Link>
        <Link href={'/old' as Route}>移す画面</Link>
      </nav>
      <p>場所 {usePathname()}</p>
      <p>条件 {useSearchParams().getAll('q').join('、')}</p>
      {children}
    </>
  );
};
const Item = ({ params: { id } }: ScreenInput) => (
  <h1>内容 {useSuspenseQuery(itemQuery(id)).data}</h1>
);
const SearchPage = () => {
  const [word, setWord] = useQueryState(
    'w',
    parseAsString
      .withDefault('')
      .withOptions({ history: 'push', shallow: true }),
  );
  return (
    <>
      <h1>検索 {word}</h1>
      <button type="button" onClick={() => setWord('1.0')}>
        1.0で探す
      </button>
    </>
  );
};
const itemPage = createPagePart(async () => ({
  default: Item,
  Metadata: ({ params }) => <title>{`題名 ${params.id}`}</title>,
  queries: ({ params }) => [itemQuery(params.id)],
}));

const FOLDERS = new Map<string, ScreenFolder>([
  ['(main)', { layout: createLayoutPart(async () => ({ default: Shell })) }],
  [
    '(main)/items',
    {
      page: createPagePart(async () => ({
        default: () => <h1>一覧の画面</h1>,
        Metadata: () => <title>一覧</title>,
        initialUrls: ({ searchParams }) => [`/api/items?${searchParams}`],
      })),
      ErrorPage: ({ retry }) => (
        <button type="button" onClick={retry}>
          失敗。再試行
        </button>
      ),
    },
  ],
  ['(main)/items/[id]', { page: itemPage, Loading: () => <p>読み込み中</p> }],
  ['(main)/plain/[id]', { page: itemPage }],
  [
    '(main)/gone',
    {
      page: createPagePart(async () => ({
        default: () => notFound(),
        Metadata: () => <title>無い画面</title>,
      })),
      // 失敗の表示や内側の外枠では受けない
      ErrorPage: () => <p>失敗</p>,
      layout: createLayoutPart(async () => ({
        default: ({ children }) => <section>内側の外枠{children}</section>,
      })),
    },
  ],
  [
    '(main)/old',
    {
      page: createPagePart(async () => ({
        default: () => redirect('/items/a' as Route),
        Metadata: () => <title>移る前</title>,
      })),
    },
  ],
  [
    '(main)/tabs',
    {
      page: createPagePart(async () => ({
        default: ({ searchParams }) =>
          searchParams.has('tab') ? (
            <h1>{searchParams.get('tab')}のタブ</h1>
          ) : (
            redirect('/tabs?tab=1' as Route)
          ),
        Metadata: () => <title>タブ</title>,
      })),
    },
  ],
  [
    '(main)/search',
    {
      page: createPagePart(async () => ({
        default: SearchPage,
        Metadata: () => <title>検索</title>,
      })),
    },
  ],
]);

const open = (path: string) => {
  window.history.replaceState(null, '', path);
  render(
    <Suspense>
      <RouterProvider router={createScreenRouter(FOLDERS)} />
    </Suspense>,
  );
};
const follow = (name: string) =>
  userEvent.click(screen.getByRole('link', { name }));
/** 応答を、呼んだときに返す */
const holdRead = () => {
  let answer = (_value: string) => {};
  read.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  );
  return (value: string) => act(async () => answer(value));
};

describe('画面を移るときの表示', () => {
  beforeEach(() => {
    vi.mocked(isMovedScreen).mockReset().mockReturnValue(true);
    read.mockReset().mockImplementation(async (id) => `${id}の1回目`);
    getQueryClient().clear();
    // 失敗をすぐ確かめる
    getQueryClient().setDefaultOptions({ queries: { retry: false } });
  });

  it('読み込み中の表示がある画面へは、すぐ移ってその表示を出す', async () => {
    open('/items');
    await screen.findByText('一覧の画面');
    const answer = holdRead();

    await follow('Aの詳細');

    expect(await screen.findByText('読み込み中')).toBeInTheDocument();
    expect(screen.getByText('場所 /items/a')).toBeInTheDocument();
    await answer('A');
    expect(await screen.findByText('内容 A')).toBeInTheDocument();
  });

  it('読み込み中の表示が無い画面へは、読み終わるまで前の画面と場所を残す', async () => {
    open('/items');
    await screen.findByText('一覧の画面');
    const answer = holdRead();

    await follow('待つA');

    await vi.waitFor(() => expect(read).toHaveBeenCalled());
    expect(screen.getByText('一覧の画面')).toBeVisible();
    // 待つ間に描き直しても、次の画面の場所にしない
    await userEvent.click(screen.getByText('描き直し 0'));
    expect(screen.getByText('描き直し 1')).toBeVisible();
    expect(screen.getByText('場所 /items')).toBeInTheDocument();
    await answer('A');
    expect(await screen.findByText('内容 A')).toBeInTheDocument();
    expect(screen.getByText('場所 /plain/a')).toBeInTheDocument();
  });

  it('リンクで開き直すと読み直し、「戻る」では前の内容を読み直さずに出す', async () => {
    open('/items/a');
    await screen.findByText('内容 aの1回目');
    await follow('Bの詳細');
    await screen.findByText('内容 bの1回目');
    read.mockImplementation(async (id) => `${id}の2回目`);

    act(() => window.history.back());
    expect(await screen.findByText('内容 aの1回目')).toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(2);

    await follow('Bの詳細');
    expect(await screen.findByText('内容 bの2回目')).toBeInTheDocument();
  });

  it('失敗の表示は、ほかの画面へ移ると消え、再試行では読み直す', async () => {
    read.mockRejectedValue(new Error('失敗'));
    open('/items/a');
    await screen.findByText('失敗。再試行');

    await follow('一覧');
    expect(await screen.findByText('一覧の画面')).toBeInTheDocument();

    await follow('Aの詳細');
    const retry = await screen.findByText('失敗。再試行');
    read.mockResolvedValue('A');
    await userEvent.click(retry);
    expect(await screen.findByText('内容 A')).toBeInTheDocument();
  });

  it('一覧の API は、URL を直接開いたときだけ先に読み始める', async () => {
    const preload = (url: string) =>
      document.querySelector(`link[rel="preload"][href="${url}"]`);
    open('/items?q=3');
    await screen.findByText('条件 3');
    expect(preload('/api/items?q=3')).toBeInTheDocument();

    await follow('絞り込む');
    await screen.findByText('条件 1.0、2');
    expect(preload('/api/items?q=1.0&q=2')).toBeNull();
  });

  it('絞り込みの条件は書かれたまま持ち、条件だけのリンクは今の画面に付ける', async () => {
    open('/items');
    await screen.findByText('一覧の画面');

    await follow('絞り込む');

    expect(await screen.findByText('条件 1.0、2')).toBeInTheDocument();
    expect(window.location.pathname + window.location.search).toBe(
      '/items?q=1.0&q=2',
    );
  });

  it('画面の中で変えた絞り込みの条件を、ほかの条件を残して URL に書き、「戻る」で元に戻す', async () => {
    open('/search?q=2.50');
    await screen.findByText('検索');

    await userEvent.click(screen.getByText('1.0で探す'));

    expect(await screen.findByText('検索 1.0')).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(window.location.search).toBe('?q=2.50&w=1.0'),
    );
    act(() => window.history.back());
    await vi.waitFor(() =>
      expect(screen.getByRole('heading')).toHaveTextContent(/^検索$/),
    );
    expect(window.location.search).toBe('?q=2.50');
  });

  it('見つからない画面では、いちばん外の外枠だけを残して 404 の表示に替え、「戻る」で元の画面に戻る', async () => {
    open('/items');
    await screen.findByText('一覧の画面');

    await follow('無い画面');

    expect(
      await screen.findByText('This page could not be found.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('navigation')).toBeVisible();
    expect(screen.queryByText(/内側の外枠/)).toBeNull();
    expect(screen.queryByText('失敗')).toBeNull();
    act(() => window.history.back());
    expect(await screen.findByText('一覧の画面')).toBeInTheDocument();
  });

  it('別の画面へ移す画面を開くと、履歴に残さず移る', async () => {
    open('/items');
    await screen.findByText('一覧の画面');

    await follow('移す画面');

    expect(await screen.findByText('内容 aの1回目')).toBeInTheDocument();
    expect(screen.getByText('場所 /items/a')).toBeInTheDocument();
    act(() => window.history.back());
    expect(await screen.findByText('一覧の画面')).toBeInTheDocument();
  });

  it('移った先の題名を読み上げで伝える。最初の画面は伝えない', async () => {
    open('/items');
    await screen.findByText('一覧の画面');
    const announcer = screen
      .getAllByRole('alert')
      .find((element) => element.ariaLive === 'assertive');
    expect(announcer).toHaveTextContent('');

    await follow('Aの詳細');
    await screen.findByText('内容 aの1回目');

    expect(announcer).toHaveTextContent('題名 a');
  });

  it('redirect() で同じ画面の別の条件へ移っても、移った先の内容を出す', async () => {
    open('/tabs');
    expect(
      await screen.findByRole('heading', { name: '1のタブ' }),
    ).toBeInTheDocument();
  });
});
