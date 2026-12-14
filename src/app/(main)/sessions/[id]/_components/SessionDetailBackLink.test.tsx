import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { detailBar } from '../styles';
import { SessionDetailBackLink } from './SessionDetailBackLink';

const navigation = vi.hoisted(() => ({ pathname: '', search: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

const id = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

describe('SessionDetailBackLink', () => {
  it.each([
    {
      name: '参加予定',
      pathname: `/sessions/${id}`,
      search: 'view=calendar&month=2026-11&q=探索&extra=1',
      href: '/sessions?view=calendar&month=2026-11',
      label: 'セッション詳細',
    },
    {
      name: '募集',
      pathname: `/recruitments/${id}`,
      search: 'q=探索&view=calendar&extra=1',
      href: '/recruitments?q=%E6%8E%A2%E7%B4%A2',
      label: '募集詳細',
    },
    {
      name: '履歴',
      pathname: `/sessions/history/${id}`,
      search: 'roles=keeper&statuses=COMPLETED&q=探索&extra=1',
      href: '/sessions/history?roles=keeper&statuses=COMPLETED',
      label: 'セッション詳細',
    },
  ])('$name の詳細から一覧の条件だけを保持して戻る', ({
    pathname,
    search,
    href,
    label,
  }) => {
    navigation.pathname = pathname;
    navigation.search = search;
    render(<SessionDetailBackLink />);

    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      href,
    );
  });

  it('履歴では2ペインのときに戻るバーを隠す設定を適用する', () => {
    navigation.pathname = `/sessions/history/${id}`;
    navigation.search = '';
    render(<SessionDetailBackLink hideInTwoPane />);

    expect(screen.getByRole('banner')).toHaveAttribute(
      'class',
      detailBar({ narrowOnly: true }),
    );
  });

  it('詳細のクエリが変わると一覧へのリンクを更新する', () => {
    navigation.pathname = `/recruitments/${id}`;
    navigation.search = 'q=first';
    const { rerender } = render(<SessionDetailBackLink />);

    expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      '/recruitments?q=first',
    );

    navigation.search = 'extra=1';
    rerender(<SessionDetailBackLink />);

    expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      '/recruitments',
    );
  });
});
