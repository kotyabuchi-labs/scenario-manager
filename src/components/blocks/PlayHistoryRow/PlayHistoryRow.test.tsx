import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PlayHistoryRow } from './PlayHistoryRow';

import type { Route } from 'next';
import type { PlayHistoryRowProps } from './PlayHistoryRow';

const props = {
  href: '/sessions/history/train-session' as Route,
  date: '2026-11-22',
  title: '廃線ラストトレイン卓',
  participants: [
    { userId: 'first', nickname: 'あかね', image: null },
    { userId: 'second', nickname: 'みなと', image: null },
  ],
  durationMinutes: 240,
  roleLabel: 'GM',
  sessionPhase: 'COMPLETED',
} satisfies PlayHistoryRowProps;

describe('PlayHistoryRow', () => {
  it('中止したセッションは所要時間を「—」と表示する', () => {
    render(
      <ul>
        <PlayHistoryRow {...props} sessionPhase="CANCELLED" />
      </ul>,
    );

    expect(screen.getByText('—')).toBeVisible();
    expect(screen.getByText('中止')).toBeVisible();
  });

  it('所要時間がないセッションは「—」と表示する', () => {
    render(
      <ul>
        <PlayHistoryRow {...props} durationMinutes={null} />
      </ul>,
    );

    expect(screen.getByText('—')).toBeVisible();
  });

  it('指定のリンク先、参加者の人数、役割と状態を表示する', () => {
    render(
      <ul>
        <PlayHistoryRow {...props} />
      </ul>,
    );

    const link = screen.getByRole('link', { name: /廃線ラストトレイン卓/ });
    expect(link).toHaveAttribute('href', props.href);
    expect(
      within(link).getByRole('img', { name: '参加者 2人' }),
    ).toHaveAttribute('aria-label', '参加者 2人');
    expect(within(link).getByText('4時間')).toBeVisible();
    expect(within(link).getByText('GM')).toBeVisible();
    expect(within(link).getByText('完了')).toBeVisible();
  });
});
