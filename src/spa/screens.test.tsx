import { Suspense, useState } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isMovedScreen } from './movedScreens';
import { createScreenRouter } from './router';
import { createLayoutPart, createPagePart } from './screens';

import { screenQuery } from '@/lib/api/screenQuery';
import { getQueryClient } from '@/lib/queryClient';

import type { Route } from 'next';
import type { PropsWithChildren } from 'react';
import type { ScreenFolder, ScreenInput } from './screens';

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
const itemPage = createPagePart(async () => ({
  default: Item,
  Metadata: ({ params }) => <title>{`題名 ${params.id}`}</title>,
  queries: ({ params }) => [itemQuery(params.id)],
}));

const FOLDERS = new Map<string, ScreenFolder>([
  ['', { layout: createLayoutPart(async () => ({ default: Shell })) }],
  [
    'items',
    {
      page: createPagePart(async () => ({
        default: () => <h1>一覧の画面</h1>,
        Metadata: () => <title>一覧</title>,
      })),
      ErrorPage: ({ retry }) => (
        <button type="button" onClick={retry}>
          失敗。再試行
        </button>
      ),
    },
  ],
  ['items/[id]', { page: itemPage, Loading: () => <p>読み込み中</p> }],
  ['plain/[id]', { page: itemPage }],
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

  it('絞り込みの条件は書かれたまま持ち、条件だけのリンクは今の画面に付ける', async () => {
    open('/items');
    await screen.findByText('一覧の画面');

    await follow('絞り込む');

    expect(await screen.findByText('条件 1.0、2')).toBeInTheDocument();
    expect(window.location.pathname + window.location.search).toBe(
      '/items?q=1.0&q=2',
    );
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
});
