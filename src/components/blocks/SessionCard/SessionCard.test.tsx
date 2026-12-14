import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionCard } from './SessionCard';

import type { Route } from 'next';
import type { SessionCardProps } from './SessionCard';

const session = {
  title: '星降る夜の約束',
  heading: 'h3',
  href: '/sessions/session-1' as Route,
  date: '2026-12-01',
  systemName: 'クトゥルフ神話TRPG',
  systemColor: 'oklch(0.674 0.103 245)',
  phase: 'PREPARATION',
  meta: <span>20:00〜23:00</span>,
} satisfies SessionCardProps;

describe('SessionCard', () => {
  it('システムの色付きチップと状態を見出しの前の同じ行に表示する', () => {
    render(<SessionCard {...session} />);

    const card = within(screen.getByRole('article'));
    const system = card.getByText(session.systemName);
    const phase = card.getByText('準備中');
    const heading = card.getByRole('heading', {
      name: session.title,
      level: 3,
    });

    expect(system.style.getPropertyValue('--system-tint')).toBe(
      'oklch(0.94 0.019 245)',
    );
    const header = system.parentElement?.parentElement;
    expect(header).toContainElement(phase);
    expect(header?.nextElementSibling).toBe(heading);
    expect(card.getByText('20:00〜23:00')).toBeVisible();
    expect(card.queryByText('初心者歓迎')).not.toBeInTheDocument();
    expect(card.queryByText('詳細を見る')).not.toBeInTheDocument();
    expect(card.queryByRole('paragraph')).not.toBeInTheDocument();
  });

  it('見出しに詳細リンクを付け、選択中のリンクと行動ラベルを表示する', () => {
    render(<SessionCard {...session} isSelected action="詳細を見る" />);

    const card = within(screen.getByRole('article'));
    const link = card.getByRole('link', { name: session.title });
    expect(link).toHaveAttribute('href', session.href);
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(card.getAllByRole('link')).toHaveLength(1);
    expect(card.getByText('詳細を見る').closest('a')).toBeNull();
  });

  it('募集文と初心者歓迎を表示し、プレビューの名前は見出しにする', () => {
    const description = '港町の失踪事件を調査します。';
    render(
      <SessionCard
        {...session}
        href={undefined}
        layout="stacked"
        phase="RECRUITING"
        description={description}
        isBeginnerFriendly
      />,
    );

    const card = within(screen.getByRole('article'));
    const system = card.getByText(session.systemName);
    expect(system.parentElement).toContainElement(card.getByText('初心者歓迎'));
    expect(card.getByText('募集中')).toBeVisible();
    expect(card.getByText(description)).toBeVisible();
    expect(card.getByRole('heading', { name: session.title })).toBeVisible();
    expect(card.queryByRole('link')).not.toBeInTheDocument();
  });

  it('日程が未定のときは未定と日程調整を表示する', () => {
    render(<SessionCard {...session} date={null} />);

    expect(screen.getByText('日程未定')).toBeInTheDocument();
    expect(screen.getByText('未定')).toBeVisible();
    expect(screen.getByText('日程調整')).toBeVisible();
  });
});
