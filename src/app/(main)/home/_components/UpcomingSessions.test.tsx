import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { mockUpcomingSessions } from './_mocks';
import { UpcomingSessions } from './UpcomingSessions';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

describe('UpcomingSessions', () => {
  it('見出しに総数と操作リンクを表示し、4件の日程・役割・状態を表示する', () => {
    render(
      <UpcomingSessions
        upcoming={{
          sessions: mockUpcomingSessions,
          totalCount: 9,
          hasMore: false,
        }}
      />,
    );

    const section = screen.getByRole('region', {
      name: '予定されているセッション',
    });
    const header = within(section);
    expect(header.getByRole('heading', { level: 2 })).toHaveTextContent(
      '予定されているセッション',
    );
    expect(header.getByText('9件')).toBeVisible();
    expect(header.getByRole('link', { name: 'すべて見る' })).toHaveAttribute(
      'href',
      '/sessions',
    );
    expect(
      header.getByRole('link', { name: 'セッションを作成' }),
    ).toHaveAttribute('href', '/sessions/new');

    const list = within(header.getByRole('list'));
    const cards = list.getAllByRole('listitem').map((card) => within(card));
    expect(cards).toHaveLength(4);
    expect(
      cards[0]?.getByRole('link', { name: '深淵の迷宮 初心者歓迎卓' }),
    ).toHaveAttribute('href', '/sessions/session-1');
    expect(cards[0]?.getByText('クトゥルフ神話TRPG')).toBeVisible();
    expect(cards[0]?.getByText('3月')).toBeVisible();
    expect(
      cards[0]?.getByText('日', { selector: 'time > span' }),
    ).toBeVisible();
    expect(
      cards[0]?.getByText('3月15日（日）').closest('time'),
    ).toHaveAttribute('datetime', '2026-03-15');
    expect(cards[0]?.getByText('13:00〜18:00')).toBeVisible();
    expect(cards[0]?.getByText('PL', { exact: true })).toBeVisible();
    expect(cards[0]?.getByText('募集中')).toBeVisible();
    expect(cards[1]?.getByText('主催', { exact: true })).toBeVisible();
    expect(cards[1]?.getByText('GM', { exact: true })).toBeVisible();
    expect(cards[1]?.getByText('準備中')).toBeVisible();
    expect(cards[1]?.getByText('20:00〜3/23(月) 00:30')).toBeVisible();
    expect(cards[2]?.getByText('観戦', { exact: true })).toBeVisible();
    expect(cards[2]?.getByText('20:00')).toBeVisible();
    expect(cards[2]?.getByText('進行中')).toBeVisible();
    expect(cards[3]?.getByText('未定')).toBeVisible();
  });

  it('予定がなくてもセッションの作成と公開卓の検索へ進める', () => {
    render(
      <UpcomingSessions
        upcoming={{ sessions: [], totalCount: 0, hasMore: false }}
      />,
    );

    expect(screen.getByText('0件')).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'セッションを作成' }),
    ).toHaveAttribute('href', '/sessions/new');
    expect(screen.getByRole('link', { name: '公開卓を探す' })).toHaveAttribute(
      'href',
      '/recruitments',
    );
  });

  it('取得上限に達した場合は確認できた予定の件数を下限として表示する', () => {
    render(
      <UpcomingSessions
        upcoming={{
          sessions: mockUpcomingSessions,
          totalCount: 9,
          hasMore: true,
        }}
      />,
    );
    expect(screen.getByText('9件以上')).toBeVisible();
  });

  it('取得上限に達して表示対象が0件のときはバッジを表示しない', () => {
    render(
      <UpcomingSessions
        upcoming={{ sessions: [], totalCount: 0, hasMore: true }}
      />,
    );
    expect(screen.getByText(/取得した範囲に参加予定/)).toBeVisible();
    expect(screen.queryByText(/0件/)).toBeNull();
  });

  it('取得失敗時は件数バッジと空表示を出さず、再試行を案内する', () => {
    render(<UpcomingSessions upcoming={null} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      '日程を取得できませんでした',
    );
    expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
    expect(screen.queryByText('0件')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '公開卓を探す' })).toBeNull();
  });
});
